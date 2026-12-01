// The client registry: where each portal client's files live on Drive.
// Stored as clients.csv for now (the smoke test drafts it); swap loadRegistry()
// for a database query when you move it into the portal's DB. Only IDs are used,
// so renaming folders in Drive never breaks routing.

import { readFile } from "node:fs/promises";

export type ClientTier = "small" | "retainer";

export interface ClientRecord {
  slug: string; // the portal workspace slug, e.g. "saohouse"
  displayName: string; // e.g. "Sao House"
  tier: ClientTier;
  driveId: string; // ANIM-8_DESIGN for small clients; the client's own drive for retainers

  // small clients (ANIM-8_DESIGN/CLIENTS/<Client>)
  clientFolderId?: string;
  designFilesFolderId?: string;
  clientAssetsFolderId?: string;

  // retainer clients (own Shared Drive)
  assetLibraryFolderId?: string; // 00_ASSET_LIBRARY
  projectsActiveFolderId?: string; // 01_PROJECTS_ACTIVE
}

export const REGISTRY_COLUMNS = [
  "slug",
  "display_name",
  "tier",
  "drive_name",
  "drive_id",
  "client_folder_id",
  "design_files_folder_id",
  "client_assets_folder_id",
  "asset_library_folder_id",
  "projects_active_folder_id",
  "note",
] as const;

/** Minimal CSV parser: handles quoted fields, embedded commas and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

export const csvCell = (v: string | undefined) =>
  v && /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : (v ?? "");

export function recordsFromCsv(text: string): ClientRecord[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) return [];
  const idx = (col: string) => header.indexOf(col);
  const get = (row: string[], col: string) => {
    const i = idx(col);
    const v = i >= 0 ? row[i]?.trim() : "";
    return v ? v : undefined;
  };
  return rows
    .map((row): ClientRecord | null => {
      const slug = get(row, "slug");
      const tier = get(row, "tier");
      const driveId = get(row, "drive_id");
      if (!slug || !driveId || (tier !== "small" && tier !== "retainer")) return null; // skipped/undecided rows
      return {
        slug,
        displayName: get(row, "display_name") ?? slug,
        tier,
        driveId,
        clientFolderId: get(row, "client_folder_id"),
        designFilesFolderId: get(row, "design_files_folder_id"),
        clientAssetsFolderId: get(row, "client_assets_folder_id"),
        assetLibraryFolderId: get(row, "asset_library_folder_id"),
        projectsActiveFolderId: get(row, "projects_active_folder_id"),
      };
    })
    .filter((r): r is ClientRecord => r !== null);
}

export interface Registry {
  get(slug: string): Promise<ClientRecord | null>;
}

export async function loadRegistry(path = process.env.CLIENT_REGISTRY_PATH ?? "clients.csv"): Promise<Registry> {
  const records = recordsFromCsv(await readFile(path, "utf8"));
  const bySlug = new Map(records.map((r) => [r.slug.toLowerCase(), r]));
  if (bySlug.size !== records.length) throw new Error("Duplicate slug in client registry");
  return { get: async (slug) => bySlug.get(slug.toLowerCase()) ?? null };
}

// ── Portal admin integration ───────────────────────────────

/**
 * Pulls the folder/drive ID out of anything an admin might paste:
 *   https://drive.google.com/drive/folders/1AbC…?usp=sharing
 *   https://drive.google.com/drive/u/0/folders/1AbC…
 *   https://drive.google.com/open?id=1AbC…
 *   a bare ID
 * Returns null if nothing usable is found.
 */
export function parseDriveFolderId(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  const fromPath = s.match(/\/folders\/([A-Za-z0-9_-]{10,})/);
  if (fromPath) return fromPath[1]!;
  const fromQuery = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (fromQuery) return fromQuery[1]!;
  return /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : null;
}

/** The fields the portal admin panel stores per client (links as pasted, or IDs). */
export interface ClientDriveSettings {
  slug: string;
  displayName: string;
  tier: ClientTier | null; // null = not set up yet → no folders created
  driveLink?: string | null; // the client's Shared Drive (retainer) or ANIM-8_DESIGN (small)
  designFilesLink?: string | null; // small
  clientAssetsLink?: string | null; // small
  assetLibraryLink?: string | null; // retainer: 00_ASSET_LIBRARY
  projectsActiveLink?: string | null; // retainer: 01_PROJECTS_ACTIVE
}

export function recordFromSettings(s: ClientDriveSettings): ClientRecord | null {
  if (!s.tier) return null;
  // small clients all live in ANIM-8_DESIGN, so their drive can come from one env var
  const driveId =
    parseDriveFolderId(s.driveLink) ?? (s.tier === "small" ? (process.env.DESIGN_DRIVE_ID ?? "") : "");
  return {
    slug: s.slug,
    displayName: s.displayName,
    tier: s.tier,
    driveId,
    designFilesFolderId: parseDriveFolderId(s.designFilesLink) ?? undefined,
    clientAssetsFolderId: parseDriveFolderId(s.clientAssetsLink) ?? undefined,
    assetLibraryFolderId: parseDriveFolderId(s.assetLibraryLink) ?? undefined,
    projectsActiveFolderId: parseDriveFolderId(s.projectsActiveLink) ?? undefined,
  };
}

/**
 * Build a Registry from your portal's own lookup — e.g.
 *   registryFromLookup((slug) => db.client.findUnique({ where: { slug } }).then(toSettings))
 */
export function registryFromLookup(
  lookup: (slug: string) => Promise<ClientDriveSettings | null>,
): Registry {
  return { get: async (slug) => {
    const settings = await lookup(slug);
    return settings ? recordFromSettings(settings) : null;
  } };
}

/** Admin-form validation: returns human-readable problems, empty if OK to save. */
export function validateSettings(s: ClientDriveSettings): string[] {
  if (!s.tier) return [];
  const record = recordFromSettings(s)!;
  const problems: string[] = [];
  if (!record.driveId) problems.push(s.tier === "small" ? "Set DESIGN_DRIVE_ID or paste the ANIM-8_DESIGN drive link" : "Paste the client's Shared Drive link");
  // A retainer shared drive alone is enough for portal uploads. Brief filing still
  // requires a library or projects folder, checked when a brief is approved.
  if (s.tier === "retainer") return problems;
  return [
    ...problems,
    ...validateRecord(record).map((p) =>
      p.replace(/^missing (\w+)_folder_id$/, "Missing $1 folder link").replace(/_/g, " "),
    ),
  ];
}

export function validateRecord(r: ClientRecord): string[] {
  const problems: string[] = [];
  if (r.tier === "small") {
    if (!r.designFilesFolderId) problems.push("missing design_files_folder_id");
    if (!r.clientAssetsFolderId) problems.push("missing client_assets_folder_id");
  } else {
    // Either folder can be missing (e.g. an asset-only retainer), but not both.
    if (!r.assetLibraryFolderId && !r.projectsActiveFolderId) {
      problems.push("missing asset_library_folder_id or projects_active_folder_id");
    }
  }
  return problems;
}
