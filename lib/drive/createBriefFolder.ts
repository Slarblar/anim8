// Runs when a brief is approved in the portal: classify → pick location → build tree →
// write BRIEF.md → file the client's reference uploads → mark complete.
//
// Safe to retry: the root folder is tagged with the brief ID. A second call for the same
// brief returns the existing folder, or finishes building it if a previous run died halfway.

import { buildTree, datePrefix, ensurePath, ensureTextFile, toFolderName, uniqueChildName } from "./build";
import type { BriefInput, ClassifyFn, FilingPlan, RetainerKind } from "./classify";
import type { DriveItem, DriveOps } from "./ops";
import { validateRecord, type ClientRecord, type Registry } from "./registry";
import {
  animationProjectTree,
  ASSET_TEMPLATES,
  assetTypeForFolder,
  DESIGN_CATEGORY_NAMES,
  projectReadme,
  smallBriefTree,
  type DesignCategory,
  type TreeNode,
} from "./templates";

export interface ReferenceFile {
  name: string;
  url: string; // e.g. the Vercel Blob URL from the intake form
  mimeType?: string;
}

export interface CreateBriefFolderInput {
  clientSlug: string;
  brief: BriefInput;
  referenceFiles?: ReferenceFile[];
  links?: Array<{ label: string; url: string }>; // Asana task, portal page… written into BRIEF.md
  now?: Date;
}

export interface CreateBriefFolderDeps {
  ops: DriveOps;
  registry: Registry;
  classify: ClassifyFn;
  /** Time zone for the YYYYMMDD prefix. Default: the production team's (Vietnam). */
  timeZone?: string;
  fetchFile?: (url: string) => Promise<Buffer>;
}

export interface CreateBriefFolderResult {
  folderId: string;
  folderName: string;
  folderUrl: string;
  plan: FilingPlan;
  needsReview: boolean; // true when Claude wasn't confident — the folder went to _TRIAGE
  reused: boolean; // true when this brief already had a complete folder
}

const PROP_BRIEF = "anim8BriefId";
const PROP_PLAN = "anim8Plan";
const PROP_STATUS = "anim8Status";

export async function createBriefFolder(
  input: CreateBriefFolderInput,
  deps: CreateBriefFolderDeps,
): Promise<CreateBriefFolderResult> {
  const { ops, registry, classify } = deps;
  const timeZone = deps.timeZone ?? process.env.FOLDER_DATE_TIMEZONE ?? "Asia/Ho_Chi_Minh";
  const fetchFile = deps.fetchFile ?? defaultFetchFile;
  const { brief } = input;

  const client = await registry.get(input.clientSlug);
  if (!client) throw new Error(`No registry entry for client "${input.clientSlug}"`);
  const problems = validateRecord(client);
  if (problems.length) throw new Error(`Registry entry "${client.slug}" is incomplete: ${problems.join(", ")}`);

  // 1. Already filed? Return it, or finish a half-built tree.
  const existing = await ops.findByAppProperty(client.driveId, PROP_BRIEF, brief.id);
  if (existing) {
    const plan = decodePlan(existing.appProperties?.[PROP_PLAN] ?? "", existing.name);
    const result = resultFor(existing, plan, true);
    if (existing.appProperties?.[PROP_STATUS] === "complete") return result;
    await populate(existing, plan, client, input, { ops, fetchFile }, false);
    return { ...result, reused: false };
  }

  // 2. Classify. Retainer briefs can only be filed into asset folders that really exist.
  const assetFolders =
    client.tier === "retainer" && client.assetLibraryFolderId ? await ops.listFolders(client.assetLibraryFolderId) : [];
  const kinds: RetainerKind[] = [];
  if (client.assetLibraryFolderId) kinds.push("asset");
  if (client.projectsActiveFolderId) kinds.push("project");
  const plan = await classify({
    brief,
    tier: client.tier,
    clientName: client.displayName,
    assetFolders: assetFolders.map((f) => f.name).filter((n) => !n.startsWith("_")),
    ...(client.tier === "retainer" ? { kinds } : {}),
  });

  // 3. Where does it go?
  const parentId = await parentFor(plan, client, assetFolders, ops);
  const base = `${datePrefix(input.now ?? new Date(), timeZone)}_${toFolderName(plan.name)}`;
  const name = await uniqueChildName(ops, parentId, base);
  const root = await ops.createFolder(parentId, name, {
    [PROP_BRIEF]: brief.id,
    [PROP_PLAN]: encodePlan(plan),
    [PROP_STATUS]: "building",
  });

  // 4. Fill it in.
  await populate(root, plan, client, input, { ops, fetchFile }, true);
  return resultFor(root, plan, false);
}

// ── steps ──────────────────────────────────────────────────

async function parentFor(
  plan: FilingPlan,
  client: ClientRecord,
  assetFolders: DriveItem[],
  ops: DriveOps,
): Promise<string> {
  const triage = plan.confidence === "low";
  if (plan.tier === "small") {
    const base = client.designFilesFolderId!;
    return triage ? (await ensurePath(ops, base, ["_TRIAGE"])).id : base;
  }
  if (plan.kind === "project") {
    const base = client.projectsActiveFolderId;
    if (!base) throw new Error(`"${client.slug}" has no 01_PROJECTS_ACTIVE folder for a project brief`);
    return triage ? (await ensurePath(ops, base, ["_TRIAGE"])).id : base;
  }
  if (!client.assetLibraryFolderId) throw new Error(`"${client.slug}" has no 00_ASSET_LIBRARY folder for an asset brief`);
  const match = assetFolders.find((f) => f.name === plan.assetFolder);
  if (triage || !match) return (await ensurePath(ops, client.assetLibraryFolderId, ["_TRIAGE"])).id;
  return match.id;
}

function treeFor(plan: FilingPlan, folderName: string): TreeNode[] {
  if (plan.tier === "small") return smallBriefTree(plan.categories);
  if (plan.kind === "project") return animationProjectTree(folderName, plan.sequences);
  const type = assetTypeForFolder(plan.assetFolder);
  return type ? ASSET_TEMPLATES[type] : [];
}

async function populate(
  root: DriveItem,
  plan: FilingPlan,
  client: ClientRecord,
  input: CreateBriefFolderInput,
  deps: { ops: DriveOps; fetchFile: (url: string) => Promise<Buffer> },
  rootIsNew: boolean,
): Promise<void> {
  const { ops } = deps;
  await buildTree(ops, root.id, treeFor(plan, root.name), { parentIsNew: rootIsNew });

  // BRIEF.md — projects keep it in 06_PROJECT_MANAGEMENT/Briefs, everything else at the root.
  const briefDoc = briefMarkdown(input, client, plan, root.name);
  let referencesParent: string;
  if (plan.tier === "retainer" && plan.kind === "project") {
    const pm = await ensurePath(ops, root.id, ["06_PROJECT_MANAGEMENT"]);
    await ensureTextFile(ops, pm.id, "README.md", projectReadme(root.name), false, "text/markdown");
    const briefs = await ensurePath(ops, pm.id, ["Briefs"]);
    await ensureTextFile(ops, briefs.id, "BRIEF.md", briefDoc, false, "text/markdown");
    referencesParent = (await ensurePath(ops, root.id, ["00_PREPRODUCTION", "References"])).id;
  } else {
    await ensureTextFile(ops, root.id, "BRIEF.md", briefDoc, rootIsNew, "text/markdown");
    referencesParent = "";
  }

  // Client reference uploads.
  const files = input.referenceFiles ?? [];
  if (files.length) {
    if (!referencesParent) {
      referencesParent =
        plan.tier === "small"
          ? (await ensurePath(ops, client.clientAssetsFolderId!, [root.name])).id // Client_Assets/<brief>
          : (await ensurePath(ops, root.id, ["_References"])).id;
    }
    for (const file of files) {
      if (await ops.findChild(referencesParent, file.name, "file")) continue;
      const body = await deps.fetchFile(file.url);
      await ops.createFile(referencesParent, file.name, file.mimeType ?? "application/octet-stream", body);
    }
  }

  await ops.setAppProperties(root.id, { [PROP_STATUS]: "complete" });
}

// ── helpers ────────────────────────────────────────────────

function resultFor(folder: DriveItem, plan: FilingPlan, reused: boolean): CreateBriefFolderResult {
  return {
    folderId: folder.id,
    folderName: folder.name,
    folderUrl: folder.url ?? `https://drive.google.com/drive/folders/${folder.id}`,
    plan,
    needsReview: plan.confidence === "low",
    reused,
  };
}

/** Compact plan stored on the folder (Drive limits a property to 124 bytes). */
export function encodePlan(plan: FilingPlan): string {
  const raw =
    plan.tier === "small"
      ? `s|${plan.categories.join(",")}`
      : plan.kind === "asset"
        ? `a|${plan.assetFolder}`
        : `p|${plan.sequences}`;
  let out = raw;
  while (Buffer.byteLength(PROP_PLAN + out, "utf8") > 124) out = out.slice(0, -1);
  return out;
}

export function decodePlan(encoded: string, folderName: string): FilingPlan {
  const [kind, value = ""] = encoded.split("|", 2) as [string, string?];
  const common = { name: folderName, confidence: "high" as const, reason: "resumed" };
  if (kind === "a") return { tier: "retainer", kind: "asset", assetFolder: value, ...common };
  if (kind === "p") return { tier: "retainer", kind: "project", sequences: Number(value) || 1, ...common };
  const categories = value
    .split(",")
    .filter((c): c is DesignCategory => (DESIGN_CATEGORY_NAMES as string[]).includes(c));
  return { tier: "small", categories, ...common };
}

function briefMarkdown(
  input: CreateBriefFolderInput,
  client: ClientRecord,
  plan: FilingPlan,
  folderName: string,
): string {
  const filing =
    plan.tier === "small"
      ? `Design Files → ${plan.categories.join(", ")}`
      : plan.kind === "asset"
        ? `Asset library → ${plan.assetFolder}`
        : `Animation project, ${plan.sequences} sequence(s)`;
  return [
    `# ${input.brief.title}`,
    "",
    `- Client: ${client.displayName}`,
    `- Folder: ${folderName}`,
    `- Filed as: ${filing}${plan.confidence === "low" ? " (NEEDS REVIEW — move out of _TRIAGE once checked)" : ""}`,
    plan.reason ? `- Why: ${plan.reason}` : "",
    `- Brief ID: ${input.brief.id}`,
    ...(input.links ?? []).map((l) => `- ${l.label}: ${l.url}`),
    "",
    "---",
    "",
    input.brief.text,
    "",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
}

async function defaultFetchFile(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't download reference file (${res.status}): ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
