import type { DriveItem, DriveOps } from "./ops";
import type { TreeNode } from "./templates";

/**
 * Creates a folder tree under parentId.
 * parentIsNew=true skips existence checks (the parent was just created, so it's empty),
 * which halves the API calls. parentIsNew=false finds-or-creates each folder, used to
 * finish a tree that a previous run left half-built.
 */
export async function buildTree(
  ops: DriveOps,
  parentId: string,
  nodes: TreeNode[],
  opts: { parentIsNew: boolean },
): Promise<void> {
  await Promise.all(
    nodes.map(async (node) => {
      const existing = opts.parentIsNew ? null : await ops.findChild(parentId, node.name, "folder");
      const folder = existing ?? (await ops.createFolder(parentId, node.name));
      const isNew = !existing;
      const work: Promise<unknown>[] = [];
      if (node.readme) work.push(ensureTextFile(ops, folder.id, "README.txt", node.readme, isNew));
      if (node.children?.length) {
        work.push(buildTree(ops, folder.id, node.children, { parentIsNew: isNew }));
      }
      await Promise.all(work);
    }),
  );
}

/** Writes a text file unless it already exists (skips the lookup when the folder is brand new). */
export async function ensureTextFile(
  ops: DriveOps,
  parentId: string,
  name: string,
  content: string,
  parentIsNew = false,
  mimeType = "text/plain",
): Promise<DriveItem> {
  if (!parentIsNew) {
    const existing = await ops.findChild(parentId, name, "file");
    if (existing) return existing;
  }
  return ops.createFile(parentId, name, mimeType, content);
}

/** Finds or creates a chain of folders, e.g. ["_TRIAGE"] or ["20261130_Menu"]. */
export async function ensurePath(ops: DriveOps, parentId: string, names: string[]): Promise<DriveItem> {
  let current: DriveItem = { id: parentId, name: "" };
  for (const name of names) {
    current = (await ops.findChild(current.id, name, "folder")) ?? (await ops.createFolder(current.id, name));
  }
  return current;
}

/** "YYYYMMDD" for the given instant in the given IANA time zone. */
export function datePrefix(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}${get("month")}${get("day")}`;
}

/** "holiday menu board!" → "HolidayMenuBoard". Keeps existing capitals ("SLCScoop" stays). */
export function toFolderName(raw: string, maxLength = 40): string {
  const ascii = raw.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const words = ascii.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const name = words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  return name.slice(0, maxLength) || "Untitled";
}

/** base, then base_02, base_03… — the first name not already used under parentId. */
export async function uniqueChildName(ops: DriveOps, parentId: string, base: string): Promise<string> {
  for (let i = 1; i <= 99; i++) {
    const candidate = i === 1 ? base : `${base}_${String(i).padStart(2, "0")}`;
    if (!(await ops.findChild(parentId, candidate, "folder"))) return candidate;
  }
  throw new Error(`Too many folders named ${base}`);
}
