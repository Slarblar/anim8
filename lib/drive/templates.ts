// Folder templates, translated 1:1 from the studio's .bat scripts.
// Edit these to change what the bot creates — no other code needs to change.

export type TreeNode = { name: string; children?: TreeNode[]; readme?: string };

const n = (name: string, ...children: TreeNode[]): TreeNode =>
  children.length ? { name, children } : { name };
const withReadme = (node: TreeNode, readme: string): TreeNode => ({ ...node, readme });

// ─────────────────────────────────────────────────────────────
// SMALL CLIENTS (ANIM-8_DESIGN/CLIENTS/<Client>)
// from _NEW_CLIENT_TEMPLATE + setup_design_files_structure.bat
// ─────────────────────────────────────────────────────────────

/** Client-level source-of-truth folder, created once inside Design Files at onboarding. */
export const MASTER_FILES: TreeNode = withReadme(
  n("_MASTER_FILES", n("Logo_Finals"), n("Brand_Assets"), n("Approved_Templates")),
  [
    "MASTER FILES - IMPORTANT!",
    "",
    "Definitive approved versions that get reused across briefs:",
    "• Final approved logo (all formats)",
    "• Master brand colors and approved fonts",
    "• Final pattern/texture files",
    "",
    "These are your source of truth files!",
  ].join("\n"),
);

/** Created when a small client is onboarded. */
export const SMALL_CLIENT_TEMPLATE: TreeNode[] = [
  n("Client_Assets"),
  n("Deliverables"), // manual live-link delivery — the bot never writes here after onboarding
  n("Design Files", MASTER_FILES),
  n("Output"),
];

/** The 8 work categories. A brief only gets the categories Claude picks for it. */
export const DESIGN_CATEGORIES = {
  Branding: n(
    "Branding",
    withReadme(
      n("Logo", n("Working_Files"), n("Versions"), n("Exports_for_Review"), n("FINALS")),
      "Working_Files: Current WIP files\nVersions: v01, v02, v03 iterations\nExports_for_Review: JPG/PNG for client feedback\nFINALS: Approved logo in all formats",
    ),
    n("Brand_Guidelines", n("Working_Files"), n("Exports_for_Review"), n("FINALS")),
    n("Color_Palette"),
    n("Typography"),
    n("Brand_Elements", n("Patterns"), n("Textures"), n("Icons"), n("Illustrations")),
  ),
  Packaging: n(
    "Packaging",
    withReadme(n("Dielines"), "Package structure templates and dielines\nInclude die-cut specs from printer"),
    withReadme(
      n("Package_Design", n("Working_Files"), n("Versions"), n("Mockups"), n("Print_Ready")),
      "Working_Files: .ai, .psd design files\nVersions: Design iterations\nMockups: 3D mockups and visualizations\nPrint_Ready: Final PDFs with bleeds, color bars",
    ),
    n("Label_Design"),
    n("Insert_Cards"),
    n("Box_Design"),
  ),
  Social_Marketing: n(
    "Social_Marketing",
    n(
      "Instagram",
      n("Feed_Posts", n("Working_Files"), n("Exports")),
      n("Stories", n("Working_Files"), n("Exports")),
      n("Reels_Covers"),
    ),
    n("Facebook", n("Posts"), n("Ads")),
    n("LinkedIn", n("Posts"), n("Carousels")),
    n("Twitter_X"),
    n("TikTok"),
    n("Pinterest"),
    withReadme(n("Templates"), "Reusable social media templates\nUpdate these for easy content creation"),
    n("Ad_Campaigns", n("Display_Ads"), n("Social_Ads"), n("Video_Ads")),
  ),
  Merchandise: n(
    "Merchandise",
    n(
      "Apparel",
      n("T-Shirts", n("Working_Files"), n("Mockups"), n("Print_Files")),
      n("Hoodies"),
      n("Hats"),
      n("Other_Apparel"),
    ),
    n("Print_Products", n("Stickers"), n("Posters"), n("Notebooks"), n("Calendars")),
    n("Promotional_Items", n("Mugs"), n("Bags"), n("Pens"), n("Other_Promo")),
    n("Mockup_Templates"),
  ),
  Product_Design: n(
    "Product_Design",
    n("Concepts", n("Sketches"), n("Renders"), n("Mood_Boards")),
    n("3D_Models", n("Working_Files"), n("Renders"), n("Technical_Drawings")),
    n("Product_Mockups"),
    n("Prototypes"),
    n("Technical_Specs"),
  ),
  Print_Collateral: n(
    "Print_Collateral",
    n("Business_Cards", n("Working_Files"), n("Print_Ready")),
    n("Letterhead"),
    n("Brochures"),
    n("Flyers"),
    n("Posters"),
    n("Signage"),
  ),
  Digital_Assets: n(
    "Digital_Assets",
    n("Email_Templates"),
    n("Web_Graphics", n("Banners"), n("Icons"), n("Buttons"), n("Headers")),
    n("Presentations"),
    n("PDF_Documents"),
  ),
  Photography_Video: n(
    "Photography_Video",
    n("Product_Photography", n("Raw_Files"), n("Edited"), n("Finals")),
    n("Brand_Photography"),
    n("Video_Content", n("Raw_Footage"), n("Edits"), n("Finals")),
  ),
} as const satisfies Record<string, TreeNode>;

export type DesignCategory = keyof typeof DESIGN_CATEGORIES;
export const DESIGN_CATEGORY_NAMES = Object.keys(DESIGN_CATEGORIES) as DesignCategory[];

/** Folders every small-client brief gets, whatever its categories. */
const BRIEF_COMMON: TreeNode[] = [
  withReadme(
    n("_Reference"),
    "Reference materials and inspiration for this brief\n• Competitor examples\n• Style references\n• Mood board images\n• Client inspiration examples",
  ),
  withReadme(
    n("_Archive"),
    "Old versions and unused concepts\n• Move superseded work here\n• Keep for reference but out of main folders\n• Don't delete - might be useful later!",
  ),
];

export function smallBriefTree(categories: DesignCategory[]): TreeNode[] {
  const unique = [...new Set(categories)].filter((c) => c in DESIGN_CATEGORIES);
  return [...unique.map((c) => DESIGN_CATEGORIES[c]), ...BRIEF_COMMON];
}

// ─────────────────────────────────────────────────────────────
// RETAINER CLIENTS (own Shared Drive)
// from Create New Characters / Environment / FX / Prop .bat
// ─────────────────────────────────────────────────────────────

export const ASSET_TEMPLATES = {
  character: [
    n("_Library"),
    n("Modeling", n("WIP"), n("Final")),
    n("Rigging", n("WIP"), n("Final")),
    n("Textures"),
    n("Shading"),
  ],
  prop: [
    n("_Library"),
    n("Modeling", n("WIP"), n("Final")),
    n("Rigging", n("WIP"), n("Final")),
    n("Textures"),
    n("Shading"),
  ],
  environment: [
    n("_Library"),
    n("Modeling", n("WIP"), n("Final")),
    n("Textures"),
    n("Shading"),
    n("Layout"),
  ],
  fx: [n("Particles"), n("Simulations"), n("Cache")],
} satisfies Record<string, TreeNode[]>;

export type AssetType = keyof typeof ASSET_TEMPLATES;

/**
 * Maps an asset-library category folder (as it exists on the drive) to a template.
 * Folders not listed here (CONCEPTS, STORYBOARD, VO, Book…) get a plain dated folder.
 */
export function assetTypeForFolder(folderName: string): AssetType | null {
  const key = folderName.toUpperCase().replace(/[^A-Z]/g, "");
  if (key === "CHARACTERS" || key === "CHARACTER") return "character";
  if (key === "PROPS" || key === "PROP") return "prop";
  if (key === "ENVIRONMENTS" || key === "ENVIRONMENT") return "environment";
  if (key === "FX" || key === "VFX") return "fx";
  return null;
}

// from Generate_a_project_NEW.bat
const pad = (i: number) => String(i * 10).padStart(3, "0");

function sequenceNode(seq: number, shotsPerSequence: number): TreeNode {
  const shots = Array.from({ length: shotsPerSequence }, (_, s) => n(`SH_${pad(s + 1)}`));
  const dept = (name: string, cache: boolean) =>
    n(name, n("Shots", ...shots), n("Work"), n("Publish"), ...(cache ? [n("Cache")] : []));
  return n(
    `SEQ_${pad(seq)}`,
    dept("Layout", false),
    dept("Animation", true),
    dept("FX", true),
    dept("Lighting", false),
    n("_Reference"),
    n("_Documentation"),
  );
}

function renderSequenceNode(seq: number): TreeNode {
  return n(
    `SEQ_${pad(seq)}`,
    n("Beauty"),
    n(
      "Passes",
      n("Diffuse"),
      n("Specular"),
      n("Shadow"),
      n("Ambient_Occlusion"),
      n("Depth"),
      n("Normal"),
    ),
    n("Utility"),
    n("Playblasts"),
  );
}

const PROJECT_README = (projectName: string) =>
  [
    `# ${projectName} - Project Documentation`,
    "",
    "## Naming Conventions",
    "Sequences: SEQ_010, SEQ_020, SEQ_030",
    "Shots: SEQ_010_SH_010, SEQ_010_SH_020",
    "Files: [sequence]_[shot]_[department]_[version].[ext]",
    "Example: SEQ_010_SH_010_anim_v001.ma",
    "Departments: layout, anim, fx, light, comp",
    "Versions: v001, v002, v003",
    "",
    "## Pipeline Structure",
    "00_PREPRODUCTION - All pre-production materials",
    "01_ASSETS - Character, environment, and prop assets",
    "02_PRODUCTION - Sequence and shot production files",
    "03_POSTPRODUCTION - Editorial, comp, color, audio",
    "04_RENDERS - Rendered output organized by sequence",
    "05_DELIVERABLES - Final exports and masters",
    "06_PROJECT_MANAGEMENT - Schedules, docs, sheets",
  ].join("\n");

export function animationProjectTree(
  projectName: string,
  sequences: number,
  shotsPerSequence = 5,
): TreeNode[] {
  const seqs = Array.from({ length: sequences }, (_, i) => i + 1);
  return [
    n(
      "00_PREPRODUCTION",
      n("Script"),
      n("Storyboards"),
      n("Animatic", n("WIP"), n("Final")),
      n("Concept_Art", n("Characters"), n("Environments"), n("Props")),
      n("References", n("Characters"), n("Environments"), n("Props"), n("Motion")),
      n("Style_Guide"),
      n("Audio", n("Temp_VO"), n("Temp_Music"), n("Temp_SFX")),
    ),
    n("01_ASSETS", n("Characters"), n("Environments"), n("Props"), n("FX")),
    n("02_PRODUCTION", ...seqs.map((s) => sequenceNode(s, shotsPerSequence))),
    n(
      "03_POSTPRODUCTION",
      n("Editorial", n("Rough_Cut"), n("Fine_Cut"), n("Final_Cut"), n("Exports")),
      n("Compositing", n("Plates"), n("WIP"), n("Final")),
      n("Color_Grading", n("LUTs"), n("Final")),
      n("Audio_Post", n("Dialog"), n("Music"), n("SFX"), n("Foley"), n("Mix")),
      n("VFX", n("2D"), n("3D"), n("Final")),
    ),
    // The .bat defined these render folders but never called the function; included here.
    n("04_RENDERS", ...seqs.map(renderSequenceNode)),
    n(
      "05_DELIVERABLES",
      n("Final_Video", n("Master"), n("Proxies"), n("Formats")),
      n("Marketing", n("Stills"), n("Trailers"), n("Social_Media")),
      n("Archive"),
    ),
    n(
      "06_PROJECT_MANAGEMENT",
      n("Schedule"),
      n("Briefs"),
      n("Meetings"),
      n("Reviews"),
      n("Documentation"),
      n("Sheets", n("Shot_List"), n("Asset_List"), n("Naming_Conventions")),
    ),
    n("_ARCHIVE"),
    n("_CACHE"),
    n("_SCRIPTS"),
    n("_TEMPLATES", n("Scene_Files"), n("Spreadsheets")),
  ];
}

/** README.md content for 06_PROJECT_MANAGEMENT, written by the orchestrator. */
export const projectReadme = PROJECT_README;

export function countFolders(nodes: TreeNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countFolders(node.children ?? []), 0);
}
