// Step 1 test: proves the credentials work, then drafts the client registry.
//
//   npx tsx scripts/drive-smoke-test.ts
//
// Read-only: it lists drives and folders and writes clients.draft.csv locally.
// It never creates, moves or deletes anything on Drive.

import { config } from "dotenv";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { driveFromEnv, GoogleDriveOps, type DriveItem } from "../lib/drive/ops";
import { csvCell, REGISTRY_COLUMNS } from "../lib/drive/registry";

config({ path: resolve(process.cwd(), ".env.local") });

const DESIGN_DRIVE_NAME = process.env.DESIGN_DRIVE_NAME ?? "ANIM-8_DESIGN";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/anim-?8[\s_-]*/g, "")
    .replace(/^\d+[\s_-]*/, "")
    .replace(/[^a-z0-9]/g, "");
const slugify = (s: string) =>
  s
    .replace(/^anim-?8[\s_-]*/i, "")
    .replace(/^\d+[\s_-]*/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const byName = (items: DriveItem[], name: string) =>
  items.find((i) => i.name.toLowerCase() === name.toLowerCase());

async function main() {
  const drive = driveFromEnv();
  const ops = new GoogleDriveOps(drive);

  const me = await drive.about.get({ fields: "user(emailAddress)" });
  console.log(`✓ Authenticated as ${me.data.user?.emailAddress}`);

  const drives = await ops.listSharedDrives();
  console.log(`✓ Can see ${drives.length} Shared Drives\n`);

  type Row = Partial<Record<(typeof REGISTRY_COLUMNS)[number], string>>;
  const rows: Row[] = [];

  // Small clients: ANIM-8_DESIGN/CLIENTS/*
  const design = byName(drives, DESIGN_DRIVE_NAME);
  const smallNames = new Map<string, string>();
  if (!design) {
    console.log(`✗ No Shared Drive named ${DESIGN_DRIVE_NAME} — is ${me.data.user?.emailAddress} a member?`);
  } else {
    const clientsFolder = byName(await ops.listFolders(design.id), "CLIENTS");
    if (!clientsFolder) console.log(`✗ ${DESIGN_DRIVE_NAME} has no CLIENTS folder`);
    else {
      console.log(`DESIGN_DRIVE_ID=${design.id}\nCLIENTS_FOLDER_ID=${clientsFolder.id}\n`);
      const clients = (await ops.listFolders(clientsFolder.id)).filter((f) => !f.name.startsWith("_"));
      for (const c of clients) {
        const sub = await ops.listFolders(c.id);
        const designFiles = byName(sub, "Design Files");
        const clientAssets = byName(sub, "Client_Assets");
        smallNames.set(norm(c.name), c.name);
        rows.push({
          slug: slugify(c.name),
          display_name: c.name,
          tier: "small",
          drive_name: DESIGN_DRIVE_NAME,
          drive_id: design.id,
          client_folder_id: c.id,
          design_files_folder_id: designFiles?.id,
          client_assets_folder_id: clientAssets?.id,
          note: [!designFiles && "no Design Files folder", !clientAssets && "no Client_Assets folder"]
            .filter(Boolean)
            .join("; "),
        });
      }
    }
  }

  // Retainer clients: every other Shared Drive
  for (const d of drives) {
    if (d.id === design?.id) continue;
    const top = await ops.listFolders(d.id);
    const assets = byName(top, "00_ASSET_LIBRARY");
    const projects = byName(top, "01_PROJECTS_ACTIVE");
    const looksLikeClient = !!(assets || projects);
    const dup = smallNames.get(norm(d.name));
    rows.push({
      slug: slugify(d.name),
      display_name: d.name,
      tier: looksLikeClient ? "retainer" : "",
      drive_name: d.name,
      drive_id: d.id,
      asset_library_folder_id: assets?.id,
      projects_active_folder_id: projects?.id,
      note: [
        !looksLikeClient && "no 00_ASSET_LIBRARY or 01_PROJECTS_ACTIVE — internal drive? left untiered",
        looksLikeClient && !assets && "no 00_ASSET_LIBRARY",
        looksLikeClient && !projects && "no 01_PROJECTS_ACTIVE",
        dup && `ALSO in CLIENTS as "${dup}" — keep one row`,
      ]
        .filter(Boolean)
        .join("; "),
    });
  }

  // Mark the matching small-client rows too
  for (const r of rows) {
    if (r.tier !== "small") continue;
    const twin = rows.find((o) => o.tier !== "small" && o.drive_name && norm(o.drive_name) === norm(r.display_name!));
    if (twin) r.note = [r.note, `ALSO has own drive "${twin.drive_name}" — keep one row`].filter(Boolean).join("; ");
  }

  const csv = [
    REGISTRY_COLUMNS.join(","),
    ...rows.map((r) => REGISTRY_COLUMNS.map((c) => csvCell(r[c])).join(",")),
  ].join("\n");
  await writeFile("clients.draft.csv", csv + "\n");

  const small = rows.filter((r) => r.tier === "small").length;
  const retainer = rows.filter((r) => r.tier === "retainer").length;
  const flagged = rows.filter((r) => r.note);
  console.log(`Wrote clients.draft.csv: ${small} small, ${retainer} retainer, ${flagged.length} flagged\n`);
  for (const r of flagged) console.log(`  ! ${r.display_name}: ${r.note}`);
}

main().catch((err) => {
  const msg = err?.response?.data?.error_description ?? err?.response?.data?.error?.message ?? err?.message ?? err;
  console.error(`✗ ${msg}`);
  if (String(msg).includes("unauthorized_client")) {
    console.error(
      "  → Domain-wide delegation isn't authorized yet. Check the Client ID and the\n" +
        "    https://www.googleapis.com/auth/drive scope in Admin console → Security → API controls.",
    );
  }
  process.exit(1);
});
