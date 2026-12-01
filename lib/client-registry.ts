import { normalizeFrameReviewLinks, type FrameReviewLink } from './frame-review-links';
import { customAlphabet } from 'nanoid';
import { unstable_noStore as noStore } from 'next/cache';
import type { ClientFieldFilter } from './asana';
import { isClientEngagement, type ClientEngagementId } from './creative-session';
import { getKv } from './kv';
import { parseDriveFolderId, validateSettings } from './drive/registry';

// Lowercase alphanumeric only, 10 chars — no ambiguous characters, easy to
// read aloud if you ever need to give someone a link over the phone.
const nanoid = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 10);

export type DriveTier = 'small' | 'retainer';

/**
 * Where approved briefs get filed on the studio's shared drives. Internal only —
 * never sent to the client's browser. Links are stored as pasted (URL or bare ID).
 */
export type DriveFilingSettings = {
  driveTier: DriveTier;
  /** retainer: the client's Shared Drive. small: blank uses DESIGN_DRIVE_ID. */
  driveLink?: string;
  designFilesLink?: string;
  clientAssetsLink?: string;
  /** retainer: 00_ASSET_LIBRARY */
  assetLibraryLink?: string;
  /** retainer: 01_PROJECTS_ACTIVE */
  projectsActiveLink?: string;
};

export type ClientRecord = {
  slug: string;
  displayName: string;
  contactEmail: string;
  /** Which Asana custom field/option value(s) identify this client's tasks */
  filters: ClientFieldFilter[];
  /** Project new submissions get created in — defaults to ANIM-8 CLIENT INTAKE */
  intakeProjectGid: string;
  /** Section within that project — defaults to the top "Untitled section" */
  intakeSectionGid: string;
  /**
   * Public Google Drive folder the client can upload into. Shown on the
   * portal so they don't have to remember the link for large files.
   */
  driveFolderUrl?: string;
  frameReviewLinks?: FrameReviewLink[];
  /**
   * When true, Your projects shows each task's Asana "Link Final".
   * For partners the studio works with closely. Missing means off.
   */
  shareFinalLinks?: boolean;
  /** Missing = folders are not created automatically for this client. */
  driveFiling?: DriveFilingSettings;
  /**
   * How new requests open: new project, editing retainer, studio retainer, and so on.
   * Missing on older records, which are treated as a new project.
   */
  engagement?: ClientEngagementId;
  active: boolean;
  /** When a link is renamed, old slug records point here. */
  redirectTo?: string;
  createdAt: string;
};

const KEY_PREFIX = 'client-portal:';

/** Hard-coded fallbacks for links shared before rename metadata existed. */
const LEGACY_SLUG_REDIRECTS: Record<string, string> = {
  'turnemsideways-2026': 'turnemsideways2026',
  turnemsideways: 'turnemsideways2026',
};

/** ANIM-8 CLIENT INTAKE — every client's submissions land here by default. */
export const DEFAULT_INTAKE_PROJECT_GID = '1216732614798537';
/** "New Submissions" — portal requests land here for client review. */
export const DEFAULT_INTAKE_SECTION_GID = '1216734900877796';

export async function getClientBySlug(slug: string): Promise<ClientRecord | null> {
  const record = await getClientRecordBySlug(slug);
  if (!record || !record.active) return null;
  return record;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Active portal whose contact email matches (case-insensitive). */
export async function getClientByEmail(email: string): Promise<ClientRecord | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const records = await listClientRecords();
  return (
    records.find((record) => record.active && normalizeEmail(record.contactEmail) === normalized) ??
    null
  );
}

/** Admin — every client record, active or deactivated, newest first. */
export async function listClientRecords(): Promise<ClientRecord[]> {
  noStore();
  const keys = await getKv().keys(`${KEY_PREFIX}*`);
  if (keys.length === 0) return [];

  const records = await Promise.all(keys.map((key) => getKv().get<ClientRecord>(key)));
  return records
    .filter((record): record is ClientRecord => !!record)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getClientPortalRedirect(slug: string): Promise<string | null> {
  const legacy = LEGACY_SLUG_REDIRECTS[slug];
  if (legacy) return legacy;

  const record = await getClientRecordBySlug(slug);
  return record?.redirectTo ?? null;
}

async function getClientRecordBySlug(slug: string): Promise<ClientRecord | null> {
  noStore();
  return getKv().get<ClientRecord>(`${KEY_PREFIX}${slug}`);
}

/** Admin — fetch a client record regardless of active/deactivated status. */
export async function getClientRecordForAdmin(slug: string): Promise<ClientRecord | null> {
  return getClientRecordBySlug(slug);
}

function validateSlug(slug: string): void {
  if (!/^[a-z0-9]+$/.test(slug)) {
    throw new Error(
      'Slug must be lowercase letters and numbers only (e.g. turnemsideways2026).'
    );
  }
}

/** Empty string clears the folder. Otherwise must be an https Google Drive URL. */
export function normalizeDriveFolderUrl(raw: string | undefined | null): string | undefined {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return undefined;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('Paste a full Google Drive folder link (https://drive.google.com/...).');
  }

  if (url.protocol !== 'https:') {
    throw new Error('Drive folder link must start with https://');
  }

  const host = url.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    throw new Error('Link must be a Google Drive URL (drive.google.com).');
  }

  return url.toString();
}

/**
 * Admin helper — run from scripts/create-client-link.ts, not exposed as a
 * public API route. Generates a random slug unless `slug` is provided.
 */
export async function createClientLink(input: {
  displayName: string;
  contactEmail: string;
  filters: ClientFieldFilter[];
  slug?: string;
  intakeProjectGid?: string;
  intakeSectionGid?: string;
  driveFolderUrl?: string;
  frameReviewLinks?: FrameReviewLink[];
  shareFinalLinks?: boolean;
  engagement?: string;
}): Promise<ClientRecord> {
  const slug = input.slug ?? `${slugify(input.displayName)}${nanoid()}`;
  validateSlug(slug);

  const existing = await getClientRecordBySlug(slug);
  if (existing?.active) {
    throw new Error(`Slug already in use: ${slug}`);
  }

  const driveFolderUrl = normalizeDriveFolderUrl(input.driveFolderUrl);
  const engagement = normalizeEngagement(input.engagement);

  const record: ClientRecord = {
    slug,
    displayName: input.displayName,
    contactEmail: input.contactEmail.trim().toLowerCase(),
    filters: input.filters,
    intakeProjectGid: input.intakeProjectGid ?? DEFAULT_INTAKE_PROJECT_GID,
    intakeSectionGid: input.intakeSectionGid ?? DEFAULT_INTAKE_SECTION_GID,
    frameReviewLinks: normalizeFrameReviewLinks(input.frameReviewLinks ?? []),
    ...(driveFolderUrl ? { driveFolderUrl } : {}),
    ...(input.shareFinalLinks ? { shareFinalLinks: true } : {}),
    engagement,
    active: true,
    createdAt: new Date().toISOString(),
  };

  await getKv().set(`${KEY_PREFIX}${slug}`, record);
  return record;
}

/** Move a client to a new slug and deactivate the old link. */
export async function renameClientLink(
  oldSlug: string,
  newSlug: string
): Promise<ClientRecord> {
  validateSlug(newSlug);

  const oldRecord = await getClientRecordBySlug(oldSlug);
  if (!oldRecord) {
    throw new Error(`No client found for slug: ${oldSlug}`);
  }

  const existing = await getClientRecordBySlug(newSlug);
  if (existing?.active) {
    throw new Error(`Slug already in use: ${newSlug}`);
  }

  const record: ClientRecord = { ...oldRecord, slug: newSlug, active: true };
  await getKv().set(`${KEY_PREFIX}${newSlug}`, record);
  await getKv().set(`${KEY_PREFIX}${oldSlug}`, {
    ...oldRecord,
    active: false,
    redirectTo: newSlug,
  });
  return record;
}

/** Revoke a link without losing history — flip `active` back to restore it. */
export async function deactivateClientLink(slug: string): Promise<void> {
  const record = await getKv().get<ClientRecord>(`${KEY_PREFIX}${slug}`);
  if (!record) throw new Error(`No client found for slug: ${slug}`);
  await getKv().set(`${KEY_PREFIX}${slug}`, { ...record, active: false });
}

/** Restore a previously deactivated client link. */
export async function reactivateClientLink(slug: string): Promise<void> {
  const record = await getKv().get<ClientRecord>(`${KEY_PREFIX}${slug}`);
  if (!record) throw new Error(`No client found for slug: ${slug}`);
  await getKv().set(`${KEY_PREFIX}${slug}`, { ...record, active: true, redirectTo: undefined });
}

function normalizeEngagement(raw: string | undefined | null): ClientEngagementId {
  const value = raw?.trim() || 'new';
  if (!isClientEngagement(value)) {
    throw new Error('Choose a client type from the list.');
  }
  return value;
}

// Compare the complete stored record so simultaneous settings edits retain unrelated fields.
async function editClient(slug: string, change: (record: ClientRecord) => ClientRecord): Promise<ClientRecord> {
  const key = KEY_PREFIX + slug;
  const kv = getKv();
  for (let attempt = 0; attempt < 4; attempt++) {
    const snapshot = await kv.eval<[], string | null>("local v=redis.call('GET',KEYS[1]); if v then return 'raw:'..v end", [key], []);
    if (!snapshot) throw new Error('Client not found.');
    const raw = snapshot.slice(4);
    const next = change(JSON.parse(raw) as ClientRecord);
    const written = await kv.eval<[string,string], number>(
      "if redis.call('GET',KEYS[1]) == ARGV[1] then redis.call('SET',KEYS[1],ARGV[2]); return 1 end; return 0",
      [key], [raw, JSON.stringify(next)]
    );
    if (written === 1) return next;
  }
  throw new Error('Client settings changed. Refresh and try again.');
}

/** Turn Asana final links on or off for this client's project cards. */
export async function updateShareFinalLinks(slug: string, enabled: boolean): Promise<ClientRecord> {
  if (typeof enabled !== 'boolean') throw new Error('Choose whether to share final links.');
  return editClient(slug, (record) => ({ ...record, shareFinalLinks: enabled }));
}

export async function updateFrameReviewLinks(slug: string, links: unknown, previous: unknown) {
  const next = normalizeFrameReviewLinks(links);
  const expected = normalizeFrameReviewLinks(previous);
  return editClient(slug, record => {
    if (JSON.stringify(record.frameReviewLinks ?? []) !== JSON.stringify(expected)) {
      throw new Error('These review links changed. Refresh before saving.');
    }
    return { ...record, frameReviewLinks: next };
  });
}

/** Set the engagement that shapes this client's new-request flow. */
export async function updateClientEngagement(slug: string, raw: string): Promise<ClientRecord> {
  const engagement = normalizeEngagement(raw);
  return editClient(slug, record => ({ ...record, engagement }));
}

/** Set or clear the client's public Google Drive folder URL. */
export async function updateClientDriveFolder(
  slug: string,
  raw: string | undefined | null
): Promise<ClientRecord> {
  const driveFolderUrl = normalizeDriveFolderUrl(raw);
  return editClient(slug, record => ({ ...record, driveFolderUrl }));
}

const DRIVE_LINK_LABELS = [
  ['driveLink', 'Shared Drive link'],
  ['designFilesLink', 'Design Files link'],
  ['clientAssetsLink', 'Client_Assets link'],
  ['assetLibraryLink', '00_ASSET_LIBRARY link'],
  ['projectsActiveLink', '01_PROJECTS_ACTIVE link'],
] as const;

export class DriveFilingError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('. '));
  }
}

/** Keeps only the links that apply to the chosen tier; null clears the setup. */
export function normalizeDriveFiling(raw: unknown): DriveFilingSettings | undefined {
  if (raw == null) return undefined;
  const input = raw as Record<string, unknown>;
  const text = (key: string) => {
    const value = typeof input[key] === 'string' ? (input[key] as string).trim() : '';
    return value || undefined;
  };
  const tier = input.driveTier;
  if (tier === null || tier === '' || tier === undefined) return undefined;
  if (tier === 'small') {
    return {
      driveTier: 'small',
      driveLink: text('driveLink'),
      designFilesLink: text('designFilesLink'),
      clientAssetsLink: text('clientAssetsLink'),
    };
  }
  if (tier === 'retainer') {
    return {
      driveTier: 'retainer',
      driveLink: text('driveLink'),
      assetLibraryLink: text('assetLibraryLink'),
      projectsActiveLink: text('projectsActiveLink'),
    };
  }
  throw new DriveFilingError(['Choose small or retainer.']);
}

/** Throws DriveFilingError listing every problem; returns the settings to store. */
export function checkDriveFiling(slug: string, raw: unknown): DriveFilingSettings | undefined {
  const driveFiling = normalizeDriveFiling(raw);
  if (!driveFiling) return undefined;
  const unreadable = DRIVE_LINK_LABELS.filter(
    ([key]) => driveFiling[key] && !parseDriveFolderId(driveFiling[key])
  ).map(([, label]) => `${label} is not a Drive folder link or ID`);
  if (unreadable.length) throw new DriveFilingError(unreadable);
  const problems = validateSettings({
    slug,
    displayName: slug,
    tier: driveFiling.driveTier,
    ...driveFiling,
  });
  if (problems.length) throw new DriveFilingError(problems);
  return driveFiling;
}

/** Set or clear where this client's approved briefs are filed. Blocks incomplete setups. */
export async function updateClientDriveFiling(slug: string, raw: unknown): Promise<ClientRecord> {
  const driveFiling = checkDriveFiling(slug, raw);
  return editClient(slug, record => ({ ...record, driveFiling }));
}

/**
 * Permanently removes a client record from KV — unlike deactivate, this
 * can't be undone (no more "reactivate"). Any other slugs that redirect
 * to this one (via renameClientLink) are cleared so they don't 404 into
 * a dangling redirect.
 */
export async function deleteClientLink(slug: string): Promise<void> {
  const record = await getKv().get<ClientRecord>(`${KEY_PREFIX}${slug}`);
  if (!record) throw new Error(`No client found for slug: ${slug}`);

  const allKeys = await getKv().keys(`${KEY_PREFIX}*`);
  const allRecords = await Promise.all(allKeys.map((key) => getKv().get<ClientRecord>(key)));
  const danglingRedirects = allRecords.filter(
    (r): r is ClientRecord => !!r && r.redirectTo === slug
  );
  await Promise.all(
    danglingRedirects.map((r) => getKv().set(`${KEY_PREFIX}${r.slug}`, { ...r, redirectTo: undefined }))
  );

  await getKv().del(`${KEY_PREFIX}${slug}`);
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}
