import {
  CLIENT_STATUS_IN_PROGRESS,
  CLIENT_STATUS_NEW_SUBMISSION,
  DESIGN_PIPELINE_GID,
  FIELD_BILLABLE_HOURS,
  FIELD_CLIENT_STATUS,
  FIELD_COST_ESTIMATE,
  FIELD_FINAL_COST,
  FIELD_LINK_FINAL,
  FIELD_DESIGN_CLIENTS,
  FIELD_PIPELINE_STATUS,
  FIELD_PRODUCTION_CLIENT,
  INTAKE_PROJECT_GID,
  KPI_PROJECT_GID,
  INTAKE_SECTION_APPROVED,
  INTAKE_SECTION_BLOCKED,
  PRODUCTION_PIPELINE_GID,
} from './client-portal-asana-config';
import { matchProductionClientOption, usesBothPipelines } from './client-portal-pipelines';
import 'server-only';

const ASANA_BASE = 'https://app.asana.com/api/1.0';
const WORKSPACE_GID =
  process.env.ASANA_WORKSPACE_GID ?? '1210991035370090';

function getToken(): string {
  const token = process.env.ASANA_ACCESS_TOKEN ?? process.env.ASANA_PAT;
  if (!token) {
    throw new Error('ASANA_ACCESS_TOKEN or ASANA_PAT is not set');
  }
  return token;
}

async function asanaFetchPage<T>(
  path: string,
  init: RequestInit = {}
): Promise<{ data: T; offset?: string }> {
  const res = await fetch(`${ASANA_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
    // Client dashboards should always show live status — never cache Asana reads.
    cache: 'no-store',
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Asana API ${path} failed: ${res.status} ${body}`);
  }

  const json = (await res.json()) as { data: T; next_page?: { offset?: string } };
  return { data: json.data, offset: json.next_page?.offset };
}

async function asanaFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const page = await asanaFetchPage<T>(path, init);
  return page.data;
}

export type ClientFieldFilter = { fieldGid: string; optionGid: string };

export type TaskProgress = {
  totalSubtasks: number;
  completedSubtasks: number;
  /** null when no subtasks exist yet (typical for intake). */
  percent: number | null;
};

export type ClientPortalTask = {
  gid: string;
  name: string;
  dueOn: string | null;
  billableHours: number | null;
  costEstimate: number | null;
  /** Invoiced / actual cost from Asana "Cost". */
  finalCost: number | null;
  /** True when estimates are set and client can approve or reject. */
  needsClientApproval: boolean;
  /** Asana "Link Final". Empty means no folder or final deliverable has been filed. */
  finalLink: string | null;
  progress: TaskProgress;
};

export type ClientPortalActiveTask = ClientPortalTask & {
  pipeline: 'Production' | 'Design';
  status: string | null;
};

export type ClientPortalApprovedTask = ClientPortalTask & {
  status: string | null;
  pipeline?: 'Production' | 'Design' | null;
};

export type ClientPortalPastTask = ClientPortalTask & {
  pipeline: 'Production' | 'Design' | null;
  status: string | null;
  completedAt: string | null;
};

export type ClientPortalTasks = {
  pending: ClientPortalTask[];
  approved: ClientPortalApprovedTask[];
  active: ClientPortalActiveTask[];
  past: ClientPortalPastTask[];
};

type AsanaCustomFieldRaw = {
  gid: string;
  number_value?: number | null;
  text_value?: string | null;
  display_value?: string | null;
  enum_value?: { gid?: string | null; name?: string | null } | null;
};

type AsanaTaskRaw = {
  gid: string;
  name: string;
  due_on: string | null;
  completed: boolean;
  completed_at?: string | null;
  permalink_url?: string;
  num_subtasks?: number;
  custom_fields?: AsanaCustomFieldRaw[];
  memberships?: Array<{
    section?: { gid?: string; name?: string | null } | null;
  }>;
};

const TASK_OPT_FIELDS = [
  'name',
  'due_on',
  'completed',
  'completed_at',
  'permalink_url',
  'num_subtasks',
  'memberships.section.name',
  'custom_fields.gid',
  'custom_fields.number_value',
  'custom_fields.text_value',
  'custom_fields.display_value',
  'custom_fields.enum_value.name',
  'custom_fields.enum_value.gid',
].join(',');

const TASK_DETAIL_OPT_FIELDS = [
  'name',
  'permalink_url',
  'custom_fields.gid',
  'custom_fields.number_value',
  'custom_fields.enum_value.gid',
  'custom_fields.enum_value.name',
].join(',');

function readEnumCustomFieldOptionGid(
  customFields: AsanaCustomFieldRaw[] | undefined,
  fieldGid: string
): string | null {
  const field = customFields?.find((item) => item.gid === fieldGid);
  return field?.enum_value?.gid ?? null;
}

function taskNeedsClientApproval(task: AsanaTaskRaw): boolean {
  if (readEnumCustomFieldOptionGid(task.custom_fields, FIELD_CLIENT_STATUS) !== CLIENT_STATUS_NEW_SUBMISSION) {
    return false;
  }
  return (
    readNumberCustomField(task.custom_fields, FIELD_BILLABLE_HOURS) != null &&
    readNumberCustomField(task.custom_fields, FIELD_COST_ESTIMATE) != null
  );
}

function readNumberCustomField(
  customFields: AsanaCustomFieldRaw[] | undefined,
  fieldGid: string
): number | null {
  const field = customFields?.find((item) => item.gid === fieldGid);
  if (field?.number_value == null) return null;
  return field.number_value;
}

function readTextCustomField(
  customFields: AsanaCustomFieldRaw[] | undefined,
  fieldGid: string
): string | null {
  const field = customFields?.find((item) => item.gid === fieldGid);
  const raw = field?.text_value ?? field?.display_value;
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value || null;
}

function readEnumCustomFieldLabel(
  customFields: AsanaCustomFieldRaw[] | undefined,
  fieldGid: string
): string | null {
  const field = customFields?.find((item) => item.gid === fieldGid);
  const raw = field?.enum_value?.name ?? field?.display_value;
  if (!raw) return null;

  // Strip leading emoji / symbols from Asana labels like "🔄 In Progress".
  const cleaned = raw.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  return cleaned || raw.trim();
}

function sectionLabel(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
}

function isPastLabel(raw: string | null | undefined): boolean {
  return /^(complete[d]?|done|archiv(e|ed))\b/.test(sectionLabel(raw));
}

/** Board columns used for studio housekeeping, not client project oversight. */
export function isInternalOrgSection(name: string | null | undefined): boolean {
  return /^(templates?|weekly sops?)$/.test(sectionLabel(name));
}

const LATER_WORK_SECTION = /^(in progress|review|blocked\/waiting|approved projects)$/;
const PLANNING_SECTION = /^(new submissions?|processing)$/;

/**
 * Planning comes from New Submissions and Processing.
 * A task that has also moved into a later column stays with that later column.
 */
export function isPlanningColumnTask(task: {
  memberships?: Array<{ section?: { name?: string | null } | null }>;
}): boolean {
  const labels = (task.memberships ?? [])
    .map((membership) => sectionLabel(membership.section?.name))
    .filter(Boolean);
  if (labels.some((label) => LATER_WORK_SECTION.test(label))) return false;
  return labels.some((label) => PLANNING_SECTION.test(label));
}

/** True when a task belongs only to studio housekeeping columns. */
export function isHiddenFromClientPortal(task: {
  memberships?: Array<{ section?: { name?: string | null } | null }>;
}): boolean {
  return (task.memberships ?? []).some((membership) => isInternalOrgSection(membership.section?.name));
}

function isHiddenInternalTask(task: AsanaTaskRaw): boolean {
  return isHiddenFromClientPortal(task);
}

/** Complete checkbox, or a Complete / Archived / Done pipeline column or status. */
function isPastTask(task: AsanaTaskRaw): boolean {
  if (task.completed) return true;
  if (isPastLabel(readEnumCustomFieldLabel(task.custom_fields, FIELD_PIPELINE_STATUS))) {
    return true;
  }
  return (task.memberships ?? []).some((membership) => isPastLabel(membership.section?.name));
}

function completedAtDate(task: AsanaTaskRaw): string | null {
  return task.completed_at ? task.completed_at.slice(0, 10) : null;
}

function toPastPortalTask(
  task: AsanaTaskRaw,
  pipeline: 'Production' | 'Design' | null
): ClientPortalPastTask {
  const pipelineStatus = readEnumCustomFieldLabel(task.custom_fields, FIELD_PIPELINE_STATUS);
  const archivedByColumn = (task.memberships ?? []).some((membership) =>
    isPastLabel(membership.section?.name)
  );
  return {
    ...toPortalTask(task, EMPTY_PROGRESS),
    pipeline,
    status: task.completed
      ? 'Completed'
      : isPastLabel(pipelineStatus)
        ? pipelineStatus
        : archivedByColumn
          ? 'Archived'
          : pipelineStatus,
    completedAt: completedAtDate(task),
    needsClientApproval: false,
  };
}

function sortPastTasks(tasks: ClientPortalPastTask[]): ClientPortalPastTask[] {
  return [...tasks].sort((a, b) => {
    if (a.completedAt && b.completedAt) return b.completedAt.localeCompare(a.completedAt);
    if (a.completedAt) return -1;
    if (b.completedAt) return 1;
    if (!a.dueOn && !b.dueOn) return 0;
    if (!a.dueOn) return 1;
    if (!b.dueOn) return -1;
    return b.dueOn.localeCompare(a.dueOn);
  });
}

async function searchProjectTasks(
  projectGid: string,
  filters: ClientFieldFilter[],
  options: { completed?: boolean } = {}
): Promise<AsanaTaskRaw[]> {
  if (filters.length === 0) return [];
  const seen = new Map<string, AsanaTaskRaw>();
  const completed = options.completed ?? false;

  for (const filter of filters) {
    const params = new URLSearchParams({
      opt_fields: TASK_OPT_FIELDS,
      completed: completed ? 'true' : 'false',
      // Portal cards are parent tasks only — subtasks feed progress bars, not the list.
      is_subtask: 'false',
      limit: '100',
    });
    if (completed) {
      params.set('sort_by', 'completed_at');
      params.set('sort_ascending', 'false');
    }
    params.set(`custom_fields.${filter.fieldGid}.value`, filter.optionGid);
    params.append('projects.any', projectGid);

    const tasks = await asanaFetch<AsanaTaskRaw[]>(
      `/workspaces/${WORKSPACE_GID}/tasks/search?${params.toString()}`
    );

    for (const task of tasks) seen.set(task.gid, task);
  }

  const tasks = Array.from(seen.values()).filter((task) => !/^\[template\]/i.test(task.name.trim()));
  return completed ? tasks : sortTasksByDueDate(tasks);
}

/** True when any of the client's Asana options is set on the task. */
export function taskMatchesAnyFilter(
  task: { custom_fields?: AsanaCustomFieldRaw[] },
  filters: ClientFieldFilter[]
): boolean {
  return filters.some(
    (filter) => readEnumCustomFieldOptionGid(task.custom_fields, filter.fieldGid) === filter.optionGid
  );
}

function uniqueFilters(filters: ClientFieldFilter[]): ClientFieldFilter[] {
  const seen = new Set<string>();
  return filters.filter((filter) => {
    const key = `${filter.fieldGid}:${filter.optionGid}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Every parent task in a project. Search is capped at 100, which drops older KPI work. */
async function listProjectTasks(projectGid: string): Promise<AsanaTaskRaw[]> {
  const tasks: AsanaTaskRaw[] = [];
  let offset: string | undefined;
  do {
    const params = new URLSearchParams({ opt_fields: TASK_OPT_FIELDS, limit: '100' });
    if (offset) params.set('offset', offset);
    const page = await asanaFetchPage<AsanaTaskRaw[]>(`/projects/${projectGid}/tasks?${params}`);
    tasks.push(...page.data);
    offset = page.offset;
  } while (offset);
  return tasks.filter((task) => !/^\[template\]/i.test(task.name.trim()));
}

let kpiTaskCache: { at: number; tasks: AsanaTaskRaw[] } | null = null;
const KPI_TASK_CACHE_MS = 60_000;

async function listKpiTasks(): Promise<AsanaTaskRaw[]> {
  if (kpiTaskCache && Date.now() - kpiTaskCache.at < KPI_TASK_CACHE_MS) return kpiTaskCache.tasks;
  const tasks = await listProjectTasks(KPI_PROJECT_GID);
  kpiTaskCache = { at: Date.now(), tasks };
  return tasks;
}

/** Cap concurrent Asana reads — unbounded Promise.all trips their simultaneous-request 429. */
const ASANA_READ_CONCURRENCY = 5;
const ASANA_RETRY_MAX = 4;

const EMPTY_PROGRESS: TaskProgress = {
  totalSubtasks: 0,
  completedSubtasks: 0,
  percent: null,
};

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];

  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

async function listSubtasks(taskGid: string): Promise<Array<{ completed: boolean }>> {
  const items: Array<{ completed: boolean }> = [];
  let offset: string | undefined;

  do {
    const params = new URLSearchParams({
      opt_fields: 'completed',
      limit: '100',
    });
    if (offset) params.set('offset', offset);

    let attempt = 0;
    let json: {
      data?: Array<{ completed: boolean }>;
      next_page?: { offset?: string };
    } | null = null;

    while (attempt <= ASANA_RETRY_MAX) {
      const res = await fetch(
        `${ASANA_BASE}/tasks/${taskGid}/subtasks?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${getToken()}` },
          cache: 'no-store',
        }
      );

      if (res.ok) {
        json = (await res.json()) as {
          data?: Array<{ completed: boolean }>;
          next_page?: { offset?: string };
        };
        break;
      }

      const body = await res.text().catch(() => '');
      if (res.status === 429 && attempt < ASANA_RETRY_MAX) {
        const retryAfterSec = Number(res.headers.get('Retry-After'));
        const delayMs = Number.isFinite(retryAfterSec)
          ? retryAfterSec * 1000
          : 400 * 2 ** attempt;
        await sleep(delayMs);
        attempt += 1;
        continue;
      }

      throw new Error(`Asana subtasks ${taskGid} failed: ${res.status} ${body}`);
    }

    if (!json) {
      throw new Error(`Asana subtasks ${taskGid} failed: exhausted retries`);
    }

    items.push(...(json.data ?? []));
    offset = json.next_page?.offset;
  } while (offset);

  return items;
}

async function getSubtaskProgress(taskGid: string): Promise<TaskProgress> {
  const subtasks = await listSubtasks(taskGid);
  const totalSubtasks = subtasks.length;
  const completedSubtasks = subtasks.filter((subtask) => subtask.completed).length;

  return {
    totalSubtasks,
    completedSubtasks,
    percent:
      totalSubtasks === 0
        ? null
        : Math.round((completedSubtasks / totalSubtasks) * 100),
  };
}

/** Progress fetch that never fails the portal — one bad task stays empty. */
async function getSubtaskProgressSafe(taskGid: string): Promise<TaskProgress> {
  try {
    return await getSubtaskProgress(taskGid);
  } catch (err) {
    console.error(`Subtask progress failed for ${taskGid}`, err);
    return EMPTY_PROGRESS;
  }
}

function displayTaskName(name: string): string {
  return name.replace(/^\[[^\]]+\]\s*/, '').trim() || name;
}

function toPortalTask(task: AsanaTaskRaw, progress: TaskProgress): ClientPortalTask {
  return {
    gid: task.gid,
    name: displayTaskName(task.name),
    dueOn: task.due_on,
    billableHours: readNumberCustomField(task.custom_fields, FIELD_BILLABLE_HOURS),
    costEstimate: readNumberCustomField(task.custom_fields, FIELD_COST_ESTIMATE),
    finalCost: readNumberCustomField(task.custom_fields, FIELD_FINAL_COST),
    needsClientApproval: taskNeedsClientApproval(task),
    finalLink: readTextCustomField(task.custom_fields, FIELD_LINK_FINAL),
    progress,
  };
}

function sortTasksByDueDate<T extends { due_on: string | null }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if (!a.due_on && !b.due_on) return 0;
    if (!a.due_on) return 1;
    if (!b.due_on) return -1;
    return a.due_on.localeCompare(b.due_on);
  });
}

/**
 * Planning (pending + approved) = New Submissions, Processing, and other intake
 * tasks that have not moved into a later column.
 * Active = production or design work past Processing (not complete/archived).
 * Archives (past) = completed tasks, still-open tasks in a Complete / Archived / Done column,
 * and completed tasks from the Anim8 KPI project (scored work that may never have lived on a pipeline board).
 * KPI rows are matched on Services Clients or the Production Client field, and the whole project is read so older months are not cut off at 100.
 *
 * Subtask progress is only fetched for active pipeline tasks (shown in the UI).
 * Pending/approved/past use empty progress so large lists don't 429 Asana.
 */
export type PortalClientContext = {
  /** IP builds and studio retainers read Production and Creative. */
  engagement?: string | null;
  /** Portal display name and slug, used to find the production Client option. */
  names?: string[];
};

async function productionFiltersFor(
  filters: ClientFieldFilter[],
  names: string[]
): Promise<ClientFieldFilter[]> {
  const labels = [...names];
  const services = filters.find((filter) => filter.fieldGid === FIELD_DESIGN_CLIENTS);
  if (services) {
    const options = await getCustomFieldEnumOptions(FIELD_DESIGN_CLIENTS);
    const option = options.find((item) => item.gid === services.optionGid);
    if (option) labels.push(option.name);
  }
  const match = matchProductionClientOption(
    await getCustomFieldEnumOptions(FIELD_PRODUCTION_CLIENT),
    labels
  );
  return match ? [{ fieldGid: FIELD_PRODUCTION_CLIENT, optionGid: match.gid }] : [];
}

export async function getClientPortalTasks(
  filters: ClientFieldFilter[],
  intakeProjectGid: string = INTAKE_PROJECT_GID,
  client: PortalClientContext = {}
): Promise<ClientPortalTasks> {
  const productionClientFilters = await productionFiltersFor(filters, client.names ?? []);
  const productionFilters = usesBothPipelines(client.engagement) ? productionClientFilters : filters;
  // KPI tasks are usually tagged with the Production "Client" field, not Services Clients.
  const kpiFilters = uniqueFilters([...filters, ...productionClientFilters]);
  const [
    intakeRaw,
    productionRaw,
    designRaw,
    intakeDoneRaw,
    productionDoneRaw,
    designDoneRaw,
    kpiProjectRaw,
  ] = await Promise.all([
    searchProjectTasks(intakeProjectGid, filters),
    searchProjectTasks(PRODUCTION_PIPELINE_GID, productionFilters),
    searchProjectTasks(DESIGN_PIPELINE_GID, filters),
    searchProjectTasks(intakeProjectGid, filters, { completed: true }),
    searchProjectTasks(PRODUCTION_PIPELINE_GID, productionFilters, { completed: true }),
    searchProjectTasks(DESIGN_PIPELINE_GID, filters, { completed: true }),
    listKpiTasks(),
  ]);
  const kpiDoneRaw = kpiProjectRaw.filter(
    (task) => task.completed && taskMatchesAnyFilter(task, kpiFilters)
  );

  const pastRaw = new Map<string, AsanaTaskRaw & { pipeline: 'Production' | 'Design' | null }>();
  const activeRaw = new Map<string, AsanaTaskRaw & { pipeline: 'Production' | 'Design' }>();
  const planningRaw = new Map<string, AsanaTaskRaw & { pipeline: 'Production' | 'Design' | null }>();

  function addPast(task: AsanaTaskRaw, pipeline: 'Production' | 'Design' | null) {
    const existing = pastRaw.get(task.gid);
    if (!existing || (existing.pipeline == null && pipeline != null)) {
      pastRaw.set(task.gid, { ...task, pipeline });
    }
  }

  function addPlanning(task: AsanaTaskRaw, pipeline: 'Production' | 'Design' | null) {
    const existing = planningRaw.get(task.gid);
    if (!existing || (existing.pipeline == null && pipeline != null)) {
      planningRaw.set(task.gid, { ...task, pipeline });
    }
  }

  function placeOpenTask(task: AsanaTaskRaw, pipeline: 'Production' | 'Design') {
    if (isPastTask(task)) {
      planningRaw.delete(task.gid);
      activeRaw.delete(task.gid);
      addPast(task, pipeline);
      return;
    }
    if (isPlanningColumnTask(task)) {
      if (!activeRaw.has(task.gid)) addPlanning(task, pipeline);
      return;
    }
    planningRaw.delete(task.gid);
    if (!activeRaw.has(task.gid)) activeRaw.set(task.gid, { ...task, pipeline });
  }

  for (const task of productionRaw) {
    if (!isHiddenInternalTask(task)) placeOpenTask(task, 'Production');
  }
  for (const task of designRaw) {
    if (!isHiddenInternalTask(task)) placeOpenTask(task, 'Design');
  }

  for (const task of productionDoneRaw) {
    if (!isHiddenInternalTask(task)) addPast(task, 'Production');
  }
  for (const task of designDoneRaw) {
    if (!isHiddenInternalTask(task)) addPast(task, 'Design');
  }
  for (const task of intakeDoneRaw) {
    if (!isHiddenInternalTask(task)) addPast(task, null);
  }
  // After the pipeline boards, so a task that also lived there keeps its
  // Production / Design label. KPI-only work archives with no pipeline.
  for (const task of kpiDoneRaw) {
    if (!isHiddenInternalTask(task)) addPast(task, null);
  }

  const takenGids = new Set([...activeRaw.keys(), ...pastRaw.keys(), ...planningRaw.keys()]);
  const intakeOnlyRaw = intakeRaw.filter(
    (task) => !takenGids.has(task.gid) && !isHiddenInternalTask(task)
  );

  const pendingRaw = intakeOnlyRaw.filter(
    (task) =>
      !isPastTask(task) &&
      readEnumCustomFieldOptionGid(task.custom_fields, FIELD_CLIENT_STATUS) ===
        CLIENT_STATUS_NEW_SUBMISSION
  );
  const approvedRaw = intakeOnlyRaw.filter(
    (task) =>
      !isPastTask(task) &&
      readEnumCustomFieldOptionGid(task.custom_fields, FIELD_CLIENT_STATUS) !==
        CLIENT_STATUS_NEW_SUBMISSION
  );
  for (const task of intakeOnlyRaw) {
    if (isPastTask(task)) addPast(task, null);
  }

  const seenPlanning = new Set([...pendingRaw, ...approvedRaw].map((task) => task.gid));
  for (const task of sortTasksByDueDate(Array.from(planningRaw.values()))) {
    if (seenPlanning.has(task.gid)) continue;
    if (taskNeedsClientApproval(task)) pendingRaw.push(task);
    else approvedRaw.push(task);
  }

  const sortedActiveRaw = sortTasksByDueDate(Array.from(activeRaw.values()));

  const pending = sortTasksByDueDate(pendingRaw).map((task) => toPortalTask(task, EMPTY_PROGRESS));
  const approved = sortTasksByDueDate(approvedRaw).map((task) => ({
    ...toPortalTask(task, EMPTY_PROGRESS),
    status:
      readEnumCustomFieldLabel(task.custom_fields, FIELD_PIPELINE_STATUS) ??
      readEnumCustomFieldLabel(task.custom_fields, FIELD_CLIENT_STATUS),
    pipeline: ((): 'Production' | 'Design' | null => {
      const value = 'pipeline' in task ? task.pipeline : null;
      return value === 'Production' || value === 'Design' ? value : null;
    })(),
  }));
  const past = sortPastTasks(
    Array.from(pastRaw.values()).map((task) => toPastPortalTask(task, task.pipeline))
  );
  // Skip subtask fan-out when Asana already says there are none — otherwise
  // large client boards (100+ tasks) burn the serverless timeout on empty GETs.
  const activeWithProgress = await mapWithConcurrency(
    sortedActiveRaw,
    ASANA_READ_CONCURRENCY,
    async (task) => {
      const progress =
        (task.num_subtasks ?? 0) > 0
          ? await getSubtaskProgressSafe(task.gid)
          : EMPTY_PROGRESS;
      return {
        ...toPortalTask(task, progress),
        pipeline: task.pipeline,
        status: readEnumCustomFieldLabel(task.custom_fields, FIELD_PIPELINE_STATUS),
      };
    }
  );

  return { pending, approved, active: activeWithProgress, past };
}

/** @deprecated Use getClientPortalTasks. */
export async function getClientTasks(filters: ClientFieldFilter[]) {
  return getClientPortalTasks(filters);
}

/** Admin — quick "view in Asana" links for a client, across intake + both pipelines. */
export async function getClientTaskLinks(
  filters: ClientFieldFilter[],
  intakeProjectGid: string = INTAKE_PROJECT_GID,
  client: PortalClientContext = {}
): Promise<Array<{ gid: string; name: string; permalinkUrl: string }>> {
  const productionFilters = usesBothPipelines(client.engagement)
    ? await productionFiltersFor(filters, client.names ?? [])
    : filters;
  const [intakeRaw, productionRaw, designRaw] = await Promise.all([
    searchProjectTasks(intakeProjectGid, filters),
    searchProjectTasks(PRODUCTION_PIPELINE_GID, productionFilters),
    searchProjectTasks(DESIGN_PIPELINE_GID, filters),
  ]);

  const seen = new Map<string, AsanaTaskRaw>();
  for (const task of [...intakeRaw, ...productionRaw, ...designRaw]) {
    seen.set(task.gid, task);
  }

  return Array.from(seen.values()).map((task) => ({
    gid: task.gid,
    name: displayTaskName(task.name),
    permalinkUrl: task.permalink_url ?? '',
  }));
}

export async function createClientSubmission(input: {
  name: string;
  notes: string;
  dueOn?: string;
  projectGid: string;
  sectionGid?: string;
  extraProjectGids?: string[];
  extraSectionGids?: string[];
  customFields: Record<string, string>; // fieldGid -> enum option gid or text value
}): Promise<{ gid: string; permalink_url: string }> {
  const projects = [input.projectGid, ...(input.extraProjectGids ?? [])].filter(
    (gid, index, all) => gid && all.indexOf(gid) === index
  );
  const task = await asanaFetch<{ gid: string; permalink_url: string }>(`/tasks`, {
    method: 'POST',
    body: JSON.stringify({
      data: {
        name: input.name,
        notes: input.notes,
        due_on: input.dueOn,
        projects,
        custom_fields: input.customFields,
      },
    }),
  });

  // Section membership is set as a separate call in the Asana API — a task
  // can't be created directly into a section, only added to one after.
  // Don't fail the whole submission if this move 429s; the task already exists.
  const sections = [input.sectionGid, ...(input.extraSectionGids ?? [])].filter(
    (gid): gid is string => Boolean(gid)
  );
  for (const sectionGid of sections) {
    try {
      await asanaFetch(`/sections/${sectionGid}/addTask`, {
        method: 'POST',
        body: JSON.stringify({ data: { task: task.gid } }),
      });
    } catch (err) {
      console.error(`Failed to move submission ${task.gid} into section ${sectionGid}`, err);
    }
  }

  return task;
}

export async function createBriefIntakeTask(input: {
  name: string;
  notes: string;
  dueOn?: string;
  projectGid: string;
  sectionGid?: string;
  extraProjectGids?: string[];
  extraSectionGids?: string[];
  customFields: Record<string, string>;
  subtasks: Array<{ name: string; notes: string }>;
  comment: string;
}): Promise<{ gid: string; permalink_url: string }> {
  const task = await createClientSubmission({
    name: input.name,
    notes: input.notes,
    dueOn: input.dueOn,
    projectGid: input.projectGid,
    sectionGid: input.sectionGid,
    extraProjectGids: input.extraProjectGids,
    extraSectionGids: input.extraSectionGids,
    customFields: input.customFields,
  });

  for (const subtask of input.subtasks) {
    try {
      await asanaFetch(`/tasks/${task.gid}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({
          data: { name: subtask.name, notes: subtask.notes },
        }),
      });
    } catch (err) {
      console.error(`Failed to add brief subtask on ${task.gid}`, err);
    }
  }

  try {
    await addTaskStory(task.gid, input.comment);
  } catch (err) {
    console.error(`Failed to add brief reference comment on ${task.gid}`, err);
  }

  return task;
}

export async function createBriefSubtask(
  parentTaskGid: string,
  input: { name: string; notes: string }
): Promise<{ gid: string }> {
  return asanaFetch<{ gid: string }>(`/tasks/${parentTaskGid}/subtasks`, {
    method: 'POST',
    body: JSON.stringify({
      data: { name: input.name, notes: input.notes },
    }),
  });
}

export async function addBriefReferenceComment(taskGid: string, text: string): Promise<void> {
  await asanaFetch(`/tasks/${taskGid}/stories`, {
    method: 'POST',
    body: JSON.stringify({ data: { text } }),
  });
}

/** Adds a line to the end of the task description, unless it's already there. */
export async function appendTaskNotes(taskGid: string, line: string): Promise<void> {
  const task = await asanaFetch<{ notes?: string }>(`/tasks/${taskGid}?opt_fields=notes`);
  const notes = task.notes ?? '';
  if (notes.includes(line)) return;
  await asanaFetch(`/tasks/${taskGid}`, {
    method: 'PUT',
    body: JSON.stringify({ data: { notes: notes ? `${notes}\n\n${line}` : line } }),
  });
}

/**
 * Streams a file straight through to Asana's attachment endpoint —
 * nothing touches our own storage or the client's browser twice.
 */
export async function attachFileToTask(taskGid: string, file: File): Promise<void> {
  const form = new FormData();
  form.append('file', file, file.name);

  const res = await fetch(`${ASANA_BASE}/tasks/${taskGid}/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: form,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Attachment upload failed: ${res.status} ${body}`);
  }
}

type ClientOwnedTask = {
  gid: string;
  name: string;
  permalink_url: string;
  billableHours: number | null;
  costEstimate: number | null;
};

export async function getClientOwnedTask(
  taskGid: string,
  filters: ClientFieldFilter[]
): Promise<ClientOwnedTask | null> {
  type TaskDetail = {
    gid: string;
    name: string;
    permalink_url: string;
    custom_fields?: AsanaCustomFieldRaw[];
  };

  let task: TaskDetail;
  try {
    task = await asanaFetch<TaskDetail>(
      `/tasks/${taskGid}?opt_fields=${TASK_DETAIL_OPT_FIELDS}`
    );
  } catch {
    return null;
  }

  for (const filter of filters) {
    if (readEnumCustomFieldOptionGid(task.custom_fields, filter.fieldGid) !== filter.optionGid) {
      return null;
    }
  }

  return {
    gid: task.gid,
    name: task.name,
    permalink_url: task.permalink_url,
    billableHours: readNumberCustomField(task.custom_fields, FIELD_BILLABLE_HOURS),
    costEstimate: readNumberCustomField(task.custom_fields, FIELD_COST_ESTIMATE),
  };
}

/** True when the task carries this client's Services Clients or Production Client option. */
export async function clientOwnsPortalTask(
  taskGid: string,
  filters: ClientFieldFilter[],
  client: PortalClientContext = {}
): Promise<boolean> {
  type TaskDetail = { custom_fields?: AsanaCustomFieldRaw[] };
  let task: TaskDetail;
  try {
    task = await asanaFetch<TaskDetail>(
      `/tasks/${taskGid}?opt_fields=custom_fields.gid,custom_fields.enum_value.gid`
    );
  } catch {
    return false;
  }
  const matches = (list: ClientFieldFilter[]) =>
    list.length > 0 &&
    list.every(
      (filter) => readEnumCustomFieldOptionGid(task.custom_fields, filter.fieldGid) === filter.optionGid
    );
  if (matches(filters)) return true;
  if (!usesBothPipelines(client.engagement)) return false;
  const productionFilters = await productionFiltersFor(filters, client.names ?? []);
  return matches(productionFilters);
}

export async function getTaskFolderSource(taskGid: string): Promise<{
  name: string;
  notes: string;
  permalinkUrl: string;
}> {
  const task = await asanaFetch<{ name?: string; notes?: string; permalink_url?: string }>(
    `/tasks/${taskGid}?opt_fields=name,notes,permalink_url`
  );
  return {
    name: task.name?.trim() || 'Creative request',
    notes: task.notes ?? '',
    permalinkUrl: task.permalink_url ?? '',
  };
}

/** Writes the project folder URL into Asana's Link Final column. */
export async function setTaskFinalLink(taskGid: string, url: string): Promise<void> {
  await updateTaskCustomFields(taskGid, { [FIELD_LINK_FINAL]: url });
}

async function updateTaskCustomFields(
  taskGid: string,
  customFields: Record<string, string>
): Promise<void> {
  await asanaFetch(`/tasks/${taskGid}`, {
    method: 'PUT',
    body: JSON.stringify({ data: { custom_fields: customFields } }),
  });
}

async function moveTaskToSection(taskGid: string, sectionGid: string): Promise<void> {
  await asanaFetch(`/sections/${sectionGid}/addTask`, {
    method: 'POST',
    body: JSON.stringify({ data: { task: taskGid } }),
  });
}

async function addTaskStory(taskGid: string, text: string): Promise<void> {
  await asanaFetch(`/tasks/${taskGid}/stories`, {
    method: 'POST',
    body: JSON.stringify({ data: { text } }),
  });
}

export async function approveClientEstimate(
  taskGid: string,
  filters: ClientFieldFilter[],
  clientName: string
): Promise<void> {
  const task = await getClientOwnedTask(taskGid, filters);
  if (!task) {
    throw new Error('Task not found');
  }
  if (task.billableHours == null || task.costEstimate == null) {
    throw new Error('Estimate not ready');
  }

  await updateTaskCustomFields(taskGid, {
    [FIELD_CLIENT_STATUS]: CLIENT_STATUS_IN_PROGRESS,
  });
  await moveTaskToSection(taskGid, INTAKE_SECTION_APPROVED);
  await addTaskStory(
    taskGid,
    `[Client portal] ${clientName} approved the estimate (${task.billableHours} hrs · $${task.costEstimate.toLocaleString('en-US')}).`
  );
}

export async function rejectClientEstimate(input: {
  taskGid: string;
  filters: ClientFieldFilter[];
  clientName: string;
  contactEmail?: string;
  reason: string;
}): Promise<void> {
  const task = await getClientOwnedTask(input.taskGid, input.filters);
  if (!task) {
    throw new Error('Task not found');
  }

  const storyLines = [
    `[Client portal] ${input.clientName} rejected the estimate.`,
    `Reason: ${input.reason.trim()}`,
  ];
  if (input.contactEmail?.trim()) {
    storyLines.push(`Contact: ${input.contactEmail.trim()}`);
  }
  if (task.billableHours != null && task.costEstimate != null) {
    storyLines.push(
      `Estimate shown: ${task.billableHours} hrs · $${task.costEstimate.toLocaleString('en-US')}`
    );
  }

  await moveTaskToSection(input.taskGid, INTAKE_SECTION_BLOCKED);
  await addTaskStory(input.taskGid, storyLines.join('\n'));
}

export type AsanaEnumOption = { gid: string; name: string; enabled: boolean };

/** Admin — existing values of an enum custom field (e.g. "Design Clients"). */
export async function getCustomFieldEnumOptions(fieldGid: string): Promise<AsanaEnumOption[]> {
  const field = await asanaFetch<{ enum_options?: AsanaEnumOption[] }>(
    `/custom_fields/${fieldGid}?opt_fields=enum_options.name,enum_options.enabled`
  );
  return field.enum_options ?? [];
}

/** Admin — add a brand-new client to an enum custom field (e.g. new "Design Clients" option). */
export async function createCustomFieldEnumOption(
  fieldGid: string,
  name: string
): Promise<AsanaEnumOption> {
  return asanaFetch<AsanaEnumOption>(`/custom_fields/${fieldGid}/enum_options`, {
    method: 'POST',
    body: JSON.stringify({ data: { name, enabled: true } }),
  });
}

/** Turn a client option back on so a portal submission can be tagged with it. */
export async function enableCustomFieldEnumOption(optionGid: string): Promise<void> {
  await asanaFetch(`/enum_options/${optionGid}`, {
    method: 'PUT',
    body: JSON.stringify({ data: { enabled: true } }),
  });
}
