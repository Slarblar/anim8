// New small client → ANIM-8_DESIGN/CLIENTS/<Client> built from _NEW_CLIENT_TEMPLATE.
// Returns the registry record to save. (Retainer clients get their own Shared Drive,
// which you create by hand for now.)

import { buildTree, ensureTextFile } from "./build";
import type { DriveOps } from "./ops";
import type { ClientRecord } from "./registry";
import { SMALL_CLIENT_TEMPLATE } from "./templates";

export async function onboardSmallClient(
  ops: DriveOps,
  args: {
    slug: string;
    displayName: string; // folder name, e.g. "Invita Headspa"
    designDriveId: string; // ANIM-8_DESIGN
    clientsFolderId: string; // ANIM-8_DESIGN/CLIENTS
    links?: Array<{ label: string; url: string }>;
  },
): Promise<ClientRecord> {
  if (await ops.findChild(args.clientsFolderId, args.displayName, "folder")) {
    throw new Error(`CLIENTS/${args.displayName} already exists — add it to the registry instead`);
  }
  const root = await ops.createFolder(args.clientsFolderId, args.displayName, { anim8ClientSlug: args.slug });
  await buildTree(ops, root.id, SMALL_CLIENT_TEMPLATE, { parentIsNew: true });

  const links = args.links ?? [];
  await ensureTextFile(
    ops,
    root.id,
    "PROJECT_LINKS.txt",
    [`${args.displayName} — project links`, "", ...links.map((l) => `${l.label}: ${l.url}`), ""].join("\n"),
    true,
  );

  const [designFiles, clientAssets] = await Promise.all([
    ops.findChild(root.id, "Design Files", "folder"),
    ops.findChild(root.id, "Client_Assets", "folder"),
  ]);
  return {
    slug: args.slug,
    displayName: args.displayName,
    tier: "small",
    driveId: args.designDriveId,
    clientFolderId: root.id,
    designFilesFolderId: designFiles!.id,
    clientAssetsFolderId: clientAssets!.id,
  };
}
