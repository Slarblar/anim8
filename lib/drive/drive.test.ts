import { test } from "vitest";
import assert from "node:assert/strict";
import { createBriefFolder } from "./createBriefFolder";
import { datePrefix, toFolderName } from "./build";
import { createLimiter, type DriveItem, type DriveOps } from "./ops";
import { onboardSmallClient } from "./onboardClient";
import { csvCell, recordsFromCsv, REGISTRY_COLUMNS, type ClientRecord, type Registry } from "./registry";
import { makeClaudeClassifier, type ClassifyFn, type FilingPlan } from "./classify";
import { animationProjectTree, countFolders, smallBriefTree, ASSET_TEMPLATES } from "./templates";

// ── in-memory Drive ────────────────────────────────────────
type Node = { id: string; name: string; parent: string; folder: boolean; props: Record<string, string>; content?: string };

class FakeDrive implements DriveOps {
  nodes = new Map<string, Node>();
  creates = 0;
  failAfter = Infinity; // simulate a crash after N creates
  private seq = 0;
  constructor(roots: string[]) {
    for (const r of roots) this.nodes.set(r, { id: r, name: r, parent: "", folder: true, props: {} });
  }
  private item(n: Node): DriveItem {
    return { id: n.id, name: n.name, url: `https://drive/${n.id}`, appProperties: { ...n.props } };
  }
  children(parent: string) {
    return [...this.nodes.values()].filter((n) => n.parent === parent);
  }
  pathOf(id: string): string {
    const n = this.nodes.get(id)!;
    return n.parent ? `${this.pathOf(n.parent)}/${n.name}` : n.name;
  }
  descendants(id: string): Node[] {
    return this.children(id).flatMap((c) => [c, ...this.descendants(c.id)]);
  }
  async listSharedDrives() {
    return [];
  }
  async listFolders(parentId: string) {
    return this.children(parentId).filter((n) => n.folder).map((n) => this.item(n));
  }
  async findChild(parentId: string, name: string, kind: "folder" | "file") {
    const n = this.children(parentId).find((c) => c.name === name && c.folder === (kind === "folder"));
    return n ? this.item(n) : null;
  }
  async findByAppProperty(_driveId: string, key: string, value: string) {
    const n = [...this.nodes.values()].find((x) => x.props[key] === value);
    return n ? this.item(n) : null;
  }
  private add(parent: string, name: string, folder: boolean, props: Record<string, string> = {}, content?: string) {
    if (this.creates >= this.failAfter) throw new Error("simulated crash");
    if (!this.nodes.has(parent)) throw new Error(`no parent ${parent}`);
    this.creates++;
    const id = `id${++this.seq}`;
    this.nodes.set(id, { id, name, parent, folder, props: { ...props }, content });
    return this.item(this.nodes.get(id)!);
  }
  async createFolder(parentId: string, name: string, appProperties?: Record<string, string>) {
    return this.add(parentId, name, true, appProperties);
  }
  async createFile(parentId: string, name: string, _mime: string, body: string | Buffer) {
    return this.add(parentId, name, false, {}, body.toString());
  }
  async setAppProperties(fileId: string, appProperties: Record<string, string>) {
    Object.assign(this.nodes.get(fileId)!.props, appProperties);
  }
}

const smallClient: ClientRecord = {
  slug: "invita-headspa",
  displayName: "Invita Headspa",
  tier: "small",
  driveId: "DESIGN",
  designFilesFolderId: "DESIGN_FILES",
  clientAssetsFolderId: "CLIENT_ASSETS",
};
const retainerClient: ClientRecord = {
  slug: "saohouse",
  displayName: "Sao House",
  tier: "retainer",
  driveId: "SAO",
  assetLibraryFolderId: "ASSET_LIB",
  projectsActiveFolderId: "PROJECTS",
};
const registry: Registry = {
  get: async (s) => [smallClient, retainerClient].find((c) => c.slug === s) ?? null,
};
const fixed = (plan: FilingPlan): ClassifyFn => async () => plan;
const now = new Date("2026-11-30T23:00:00Z"); // Nov 30 in Utah, Dec 1 in Vietnam
const fetchFile = async (url: string) => Buffer.from(`bytes of ${url}`);

function retainerDrive() {
  const d = new FakeDrive(["ASSET_LIB", "PROJECTS"]);
  for (const name of ["CHARACTERS", "ENVIRONMENTS", "PROPS", "FX", "STORYBOARD", "VO"]) {
    d.nodes.set(`LIB_${name}`, { id: `LIB_${name}`, name, parent: "ASSET_LIB", folder: true, props: {} });
  }
  return d;
}

// ── tests ──────────────────────────────────────────────────

test("small brief: only chosen categories, BRIEF.md, references in Client_Assets/<brief>", async () => {
  const drive = new FakeDrive(["DESIGN_FILES", "CLIENT_ASSETS"]);
  const res = await createBriefFolder(
    {
      clientSlug: "invita-headspa",
      brief: { id: "b1", title: "Holiday promo", text: "Instagram posts for the holiday promo" },
      referenceFiles: [{ name: "logo.png", url: "https://blob/logo.png", mimeType: "image/png" }],
      links: [{ label: "Asana", url: "https://app.asana.com/x" }],
      now,
    },
    {
      ops: drive,
      registry,
      fetchFile,
      classify: fixed({ tier: "small", name: "holiday promo posts", categories: ["Social_Marketing"], confidence: "high", reason: "IG posts" }),
    },
  );
  assert.equal(res.folderName, "20261201_HolidayPromoPosts");
  assert.equal(drive.pathOf(res.folderId), "DESIGN_FILES/20261201_HolidayPromoPosts");
  const top = drive.children(res.folderId).map((n) => n.name).sort();
  assert.deepEqual(top, ["BRIEF.md", "Social_Marketing", "_Archive", "_Reference"]);
  const brief = drive.children(res.folderId).find((n) => n.name === "BRIEF.md")!.content!;
  assert.match(brief, /Asana: https:\/\/app\.asana\.com\/x/);
  const ref = drive.children("CLIENT_ASSETS")[0]!;
  assert.equal(ref.name, "20261201_HolidayPromoPosts");
  assert.equal(drive.children(ref.id)[0]!.name, "logo.png");
  assert.equal(drive.nodes.get(res.folderId)!.props.anim8Status, "complete");
  // folder count = categories + common + readmes
  const folders = drive.descendants(res.folderId).filter((n) => n.folder).length;
  assert.equal(folders, countFolders(smallBriefTree(["Social_Marketing"])));
});

test("same brief twice: second call reuses, creates nothing", async () => {
  const drive = new FakeDrive(["DESIGN_FILES", "CLIENT_ASSETS"]);
  const deps = { ops: drive, registry, fetchFile, classify: fixed({ tier: "small", name: "Menu", categories: ["Print_Collateral"], confidence: "high", reason: "" } as FilingPlan) };
  const input = { clientSlug: "invita-headspa", brief: { id: "b2", title: "Menu", text: "menu" }, now };
  const first = await createBriefFolder(input, deps);
  const before = drive.creates;
  const second = await createBriefFolder(input, deps);
  assert.equal(second.reused, true);
  assert.equal(second.folderId, first.folderId);
  assert.equal(drive.creates, before);
});

test("crash halfway, retry finishes the same tree without duplicates", async () => {
  const plan: FilingPlan = { tier: "small", name: "Rebrand", categories: ["Branding", "Print_Collateral"], confidence: "high", reason: "" };
  const reference = new FakeDrive(["DESIGN_FILES", "CLIENT_ASSETS"]);
  const input = { clientSlug: "invita-headspa", brief: { id: "b3", title: "Rebrand", text: "x" }, now };
  const full = await createBriefFolder(input, { ops: reference, registry, fetchFile, classify: fixed(plan) });
  const fullShape = reference.descendants(full.folderId).map((n) => reference.pathOf(n.id)).sort();

  const drive = new FakeDrive(["DESIGN_FILES", "CLIENT_ASSETS"]);
  drive.failAfter = 12;
  await assert.rejects(createBriefFolder(input, { ops: drive, registry, fetchFile, classify: fixed(plan) }));
  drive.failAfter = Infinity;
  let classified = false;
  const res = await createBriefFolder(input, {
    ops: drive,
    registry,
    fetchFile,
    classify: async () => ((classified = true), plan),
  });
  assert.equal(classified, false, "resume must not re-ask Claude");
  assert.equal(drive.children("DESIGN_FILES").length, 1);
  const shape = drive.descendants(res.folderId).map((n) => drive.pathOf(n.id)).sort();
  assert.deepEqual(shape, fullShape);
  assert.equal(drive.nodes.get(res.folderId)!.props.anim8Status, "complete");
});

test("retainer asset: goes into CHARACTERS with character template; same-day name gets _02", async () => {
  const drive = retainerDrive();
  const plan: FilingPlan = { tier: "retainer", kind: "asset", name: "Cup Demon", assetFolder: "CHARACTERS", confidence: "high", reason: "" };
  const a = await createBriefFolder({ clientSlug: "saohouse", brief: { id: "c1", title: "Cup Demon", text: "x" }, now }, { ops: drive, registry, fetchFile, classify: fixed(plan) });
  const b = await createBriefFolder({ clientSlug: "saohouse", brief: { id: "c2", title: "Cup Demon v2", text: "x" }, now }, { ops: drive, registry, fetchFile, classify: fixed(plan) });
  assert.equal(drive.pathOf(a.folderId), "ASSET_LIB/CHARACTERS/20261201_CupDemon");
  assert.equal(b.folderName, "20261201_CupDemon_02");
  const folders = drive.descendants(a.folderId).filter((n) => n.folder).length;
  assert.equal(folders, countFolders(ASSET_TEMPLATES.character));
});

test("retainer asset in a folder without a template (STORYBOARD) gets a plain dated folder", async () => {
  const drive = retainerDrive();
  const res = await createBriefFolder(
    { clientSlug: "saohouse", brief: { id: "c3", title: "Boards", text: "x" }, now },
    { ops: drive, registry, fetchFile, classify: fixed({ tier: "retainer", kind: "asset", name: "Opening Boards", assetFolder: "STORYBOARD", confidence: "high", reason: "" }) },
  );
  assert.deepEqual(drive.children(res.folderId).map((n) => n.name), ["BRIEF.md"]);
});

test("retainer project: full pipeline, BRIEF in 06_PROJECT_MANAGEMENT/Briefs, references in preproduction", async () => {
  const drive = retainerDrive();
  const res = await createBriefFolder(
    { clientSlug: "saohouse", brief: { id: "p1", title: "Launch", text: "x" }, referenceFiles: [{ name: "ref.jpg", url: "u" }], now },
    { ops: drive, registry, fetchFile, classify: fixed({ tier: "retainer", kind: "project", name: "Launch Teaser", sequences: 2, confidence: "high", reason: "" }) },
  );
  assert.equal(drive.pathOf(res.folderId), "PROJECTS/20261201_LaunchTeaser");
  const paths = drive.descendants(res.folderId).map((n) => drive.pathOf(n.id));
  assert.ok(paths.includes("PROJECTS/20261201_LaunchTeaser/06_PROJECT_MANAGEMENT/Briefs/BRIEF.md"));
  assert.ok(paths.includes("PROJECTS/20261201_LaunchTeaser/06_PROJECT_MANAGEMENT/README.md"));
  assert.ok(paths.includes("PROJECTS/20261201_LaunchTeaser/00_PREPRODUCTION/References/ref.jpg"));
  assert.ok(paths.includes("PROJECTS/20261201_LaunchTeaser/02_PRODUCTION/SEQ_020/Lighting/Shots/SH_050"));
  assert.ok(paths.includes("PROJECTS/20261201_LaunchTeaser/04_RENDERS/SEQ_010/Passes/Depth"));
  const folders = drive.descendants(res.folderId).filter((n) => n.folder).length;
  assert.equal(folders, countFolders(animationProjectTree("x", 2)));
});

test("low confidence goes to _TRIAGE and is flagged", async () => {
  const drive = new FakeDrive(["DESIGN_FILES", "CLIENT_ASSETS"]);
  const res = await createBriefFolder(
    { clientSlug: "invita-headspa", brief: { id: "t1", title: "stuff", text: "make it pop" }, now },
    { ops: drive, registry, fetchFile, classify: fixed({ tier: "small", name: "stuff", categories: ["Digital_Assets"], confidence: "low", reason: "vague" }) },
  );
  assert.equal(res.needsReview, true);
  assert.equal(drive.pathOf(res.folderId), "DESIGN_FILES/_TRIAGE/20261201_Stuff");
});

test("unknown client fails loudly", async () => {
  const drive = new FakeDrive([]);
  await assert.rejects(
    createBriefFolder({ clientSlug: "nope", brief: { id: "x", title: "x", text: "x" } }, { ops: drive, registry, fetchFile, classify: fixed({} as FilingPlan) }),
    /No registry entry/,
  );
});

test("onboard small client builds the _NEW_CLIENT_TEMPLATE layout", async () => {
  const drive = new FakeDrive(["CLIENTS"]);
  const rec = await onboardSmallClient(drive, { slug: "acme", displayName: "Acme Co", designDriveId: "DESIGN", clientsFolderId: "CLIENTS", links: [{ label: "Portal", url: "https://p" }] });
  const top = drive.children(rec.clientFolderId!).map((n) => n.name).sort();
  assert.deepEqual(top, ["Client_Assets", "Deliverables", "Design Files", "Output", "PROJECT_LINKS.txt"]);
  assert.ok(drive.children(rec.designFilesFolderId!).some((n) => n.name === "_MASTER_FILES"));
  await assert.rejects(onboardSmallClient(drive, { slug: "acme", displayName: "Acme Co", designDriveId: "DESIGN", clientsFolderId: "CLIENTS" }), /already exists/);
});

test("naming helpers", () => {
  assert.equal(datePrefix(now, "Asia/Ho_Chi_Minh"), "20261201");
  assert.equal(datePrefix(now, "America/Denver"), "20261130");
  assert.equal(toFolderName("holiday menu board!"), "HolidayMenuBoard");
  assert.equal(toFolderName("Bánh mì launch"), "BanhMiLaunch");
  assert.equal(toFolderName("SLCScoop recap"), "SLCScoopRecap");
  assert.equal(toFolderName("???"), "Untitled");
});

test("registry CSV round trip skips untiered rows", () => {
  const rows = [
    { slug: "saohouse", display_name: "Sao House, LLC", tier: "retainer", drive_id: "D1", asset_library_folder_id: "A", projects_active_folder_id: "P" },
    { slug: "content", display_name: "ANIM-8 CONTENT", tier: "", drive_id: "D2" },
  ] as Array<Record<string, string>>;
  const csv = [REGISTRY_COLUMNS.join(","), ...rows.map((r) => REGISTRY_COLUMNS.map((c) => csvCell(r[c])).join(","))].join("\n");
  const recs = recordsFromCsv(csv);
  assert.equal(recs.length, 1);
  assert.equal(recs[0]!.displayName, "Sao House, LLC");
  assert.equal(recs[0]!.assetLibraryFolderId, "A");
});

test("limiter never exceeds its max", async () => {
  const run = createLimiter(3);
  let active = 0;
  let peak = 0;
  await Promise.all(
    Array.from({ length: 25 }, () =>
      run(async () => {
        peak = Math.max(peak, ++active);
        await new Promise((r) => setTimeout(r, Math.random() * 5));
        active--;
      }),
    ),
  );
  assert.equal(peak, 3);
});

test("template sizes are sane", () => {
  console.log(
    `    folders: small brief (1 category) ≈ ${countFolders(smallBriefTree(["Social_Marketing"]))}, ` +
      `character = ${countFolders(ASSET_TEMPLATES.character)}, project (3 seq) = ${countFolders(animationProjectTree("x", 3))}`,
  );
  assert.ok(countFolders(animationProjectTree("x", 3)) < 400);
});

import { parseDriveFolderId, recordFromSettings, validateSettings } from "./registry";

test("admin links → folder IDs", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  assert.equal(parseDriveFolderId(`https://drive.google.com/drive/folders/${id}?usp=sharing`), id);
  assert.equal(parseDriveFolderId(`https://drive.google.com/drive/u/0/folders/${id}`), id);
  assert.equal(parseDriveFolderId(`https://drive.google.com/open?id=${id}`), id);
  assert.equal(parseDriveFolderId(`  ${id} `), id);
  assert.equal(parseDriveFolderId("not a link"), null);
  assert.equal(parseDriveFolderId(""), null);
});

test("admin settings → registry record, with validation", () => {
  process.env.DESIGN_DRIVE_ID = "0ADesignDriveId00";
  const small = recordFromSettings({ slug: "x", displayName: "X", tier: "small", designFilesLink: "https://drive.google.com/drive/folders/1DesignFiles000", clientAssetsLink: "1ClientAssets000" })!;
  assert.equal(small.driveId, "0ADesignDriveId00");
  assert.equal(small.designFilesFolderId, "1DesignFiles000");
  assert.equal(recordFromSettings({ slug: "y", displayName: "Y", tier: null }), null);
  assert.deepEqual(validateSettings({ slug: "y", displayName: "Y", tier: null }), []);
  const problems = validateSettings({ slug: "z", displayName: "Z", tier: "retainer", assetLibraryLink: "1AssetLib0000" });
  assert.deepEqual(problems, ["Paste the client's Shared Drive link"]);
  assert.deepEqual(validateSettings({ slug: "z", displayName: "Z", tier: "retainer", driveLink: "0ASaoDrive0000" }), [
    "Paste the 00_ASSET_LIBRARY or 01_PROJECTS_ACTIVE folder link (at least one)",
  ]);
  assert.deepEqual(validateSettings({ slug: "z", displayName: "Z", tier: "retainer", driveLink: "0ASaoDrive0000", projectsActiveLink: "1Projects00000" }), []);
});

test("retainer with only an asset library: classifier is told, assets file normally", async () => {
  const assetOnly: Registry = { get: async () => ({ ...retainerClient, projectsActiveFolderId: undefined }) };
  const drive = retainerDrive();
  let kinds: string[] | undefined;
  const res = await createBriefFolder(
    { clientSlug: "saohouse", brief: { id: "o1", title: "Cup Demon", text: "x" }, now },
    {
      ops: drive,
      registry: assetOnly,
      fetchFile,
      classify: async (args) => ((kinds = args.kinds), { tier: "retainer", kind: "asset", name: "Cup Demon", assetFolder: "CHARACTERS", confidence: "high", reason: "" }),
    },
  );
  assert.deepEqual(kinds, ["asset"]);
  assert.equal(drive.pathOf(res.folderId), "ASSET_LIB/CHARACTERS/20261201_CupDemon");
});

test("retainer with only a projects folder never lists a missing asset library", async () => {
  const projectsOnly: Registry = { get: async () => ({ ...retainerClient, assetLibraryFolderId: undefined }) };
  const drive = new FakeDrive(["PROJECTS"]);
  let kinds: string[] | undefined;
  const res = await createBriefFolder(
    { clientSlug: "saohouse", brief: { id: "o2", title: "Teaser", text: "x" }, now },
    {
      ops: drive,
      registry: projectsOnly,
      fetchFile,
      classify: async (args) => ((kinds = args.kinds), { tier: "retainer", kind: "project", name: "Teaser", sequences: 1, confidence: "high", reason: "" }),
    },
  );
  assert.deepEqual(kinds, ["project"]);
  assert.equal(drive.pathOf(res.folderId), "PROJECTS/20261201_Teaser");
});

test("Claude classifier can't pick a kind the drive has no folder for", async () => {
  const fakeClaude = (input: Record<string, unknown>) =>
    ({ messages: { create: async () => ({ content: [{ type: "tool_use", input }] }) } }) as never;
  const brief = { id: "k", title: "Launch", text: "x" };
  const asProject = await makeClaudeClassifier(fakeClaude({ kind: "project", name: "Launch", sequences: 2, confidence: "high", reason: "" }))({
    brief, tier: "retainer", clientName: "Sao", assetFolders: ["CHARACTERS"], kinds: ["asset"],
  });
  assert.equal(asProject.tier === "retainer" && asProject.kind, "asset");
  assert.equal(asProject.confidence, "low");
  const asAsset = await makeClaudeClassifier(fakeClaude({ kind: "asset", asset_folder: "CHARACTERS", name: "Cup", confidence: "high", reason: "" }))({
    brief, tier: "retainer", clientName: "Sao", kinds: ["project"],
  });
  assert.equal(asAsset.tier === "retainer" && asAsset.kind, "project");
  assert.equal(asAsset.confidence, "low");
});
