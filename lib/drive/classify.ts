// The one AI step: Claude reads the approved brief and decides where it should be filed.
// It can only choose from fixed lists (design categories, or the asset-library folders
// that actually exist on the client's drive), so it can never invent a path.

import Anthropic from "@anthropic-ai/sdk";
import { DESIGN_CATEGORY_NAMES, type DesignCategory } from "./templates";

export type Confidence = "high" | "low";

export type FilingPlan =
  | { tier: "small"; name: string; categories: DesignCategory[]; confidence: Confidence; reason: string }
  | { tier: "retainer"; kind: "asset"; name: string; assetFolder: string; confidence: Confidence; reason: string }
  | { tier: "retainer"; kind: "project"; name: string; sequences: number; confidence: Confidence; reason: string };

export interface BriefInput {
  id: string; // stable ID from the portal (or the Asana task gid)
  title: string;
  text: string; // the finalized brief
}

export type ClassifyFn = (args: {
  brief: BriefInput;
  tier: "small" | "retainer";
  clientName: string;
  assetFolders?: string[]; // live subfolders of 00_ASSET_LIBRARY (retainer only)
  /** Retainer only: the kinds this client's drive has a folder for. Default: both. */
  kinds?: RetainerKind[];
}) => Promise<FilingPlan>;

export type RetainerKind = "asset" | "project";

const NAME_RULES =
  "A short folder name for this brief in PascalCase with no spaces or punctuation, 1–4 words, " +
  "describing the subject (e.g. HolidayMenuBoard, CupDemon, LaunchTeaser). Do not include the client name or a date.";

export function makeClaudeClassifier(
  client = new Anthropic(),
  model = process.env.ANTHROPIC_CLASSIFIER_MODEL ?? "claude-haiku-4-5",
): ClassifyFn {
  return async ({ brief, tier, clientName, assetFolders = [], kinds = ["asset", "project"] }) => {
    const briefBlock = `<brief>\nClient: ${clientName}\nTitle: ${brief.title}\n\n${brief.text.slice(0, 12_000)}\n</brief>`;

    if (tier === "small") {
      const res = await client.messages.create({
        model,
        max_tokens: 400,
        tool_choice: { type: "tool", name: "file_brief" },
        tools: [
          {
            name: "file_brief",
            description: "Decide how a design brief is filed in the client's Design Files folder.",
            input_schema: {
              type: "object",
              properties: {
                name: { type: "string", description: NAME_RULES },
                categories: {
                  type: "array",
                  items: { type: "string", enum: DESIGN_CATEGORY_NAMES },
                  minItems: 1,
                  maxItems: 3,
                  description:
                    "The work categories this brief needs folders for. Pick only what the brief actually asks for; usually one.",
                },
                confidence: {
                  type: "string",
                  enum: ["high", "low"],
                  description: "low if the brief is vague or doesn't clearly fit the categories.",
                },
                reason: { type: "string", description: "One sentence explaining the choice." },
              },
              required: ["name", "categories", "confidence", "reason"],
            },
          },
        ],
        messages: [
          {
            role: "user",
            content: `${briefBlock}\n\nFile this design brief. Social posts and ads → Social_Marketing; logos and brand identity → Branding; menus, flyers, signage → Print_Collateral; web/email graphics and decks → Digital_Assets.`,
          },
        ],
      });
      const input = toolInput(res) as { name?: string; categories?: string[]; confidence?: string; reason?: string };
      const categories = (input.categories ?? []).filter((c): c is DesignCategory =>
        (DESIGN_CATEGORY_NAMES as string[]).includes(c),
      );
      return {
        tier: "small",
        name: input.name ?? brief.title,
        categories: categories.length ? categories : ["Digital_Assets"],
        confidence: categories.length && input.confidence === "high" ? "high" : "low",
        reason: input.reason ?? "",
      };
    }

    const res = await client.messages.create({
      model,
      max_tokens: 400,
      tool_choice: { type: "tool", name: "file_brief" },
      tools: [
        {
          name: "file_brief",
          description: "Decide how an animation-studio brief is filed on the client's Shared Drive.",
          input_schema: {
            type: "object",
            properties: {
              kind: {
                type: "string",
                enum: kinds,
                description:
                  "asset = one character, prop, environment, FX element, concept, storyboard or VO piece built for reuse. " +
                  "project = a finished animated piece with shots/sequences (a video, episode, ad, short)." +
                  (kinds.length === 1 ? ` This client's drive only takes ${kinds[0]} briefs.` : ""),
              },
              asset_folder: {
                type: "string",
                enum: assetFolders.length ? assetFolders : ["(none)"],
                description: "For kind=asset: which existing asset-library folder it belongs in.",
              },
              sequences: {
                type: "integer",
                minimum: 1,
                maximum: 10,
                description: "For kind=project: estimated number of sequences. 1 for short social pieces.",
              },
              name: { type: "string", description: NAME_RULES },
              confidence: { type: "string", enum: ["high", "low"] },
              reason: { type: "string", description: "One sentence explaining the choice." },
            },
            required: ["kind", "name", "confidence", "reason"],
          },
        },
      ],
      messages: [{ role: "user", content: `${briefBlock}\n\nFile this brief.` }],
    });
    const input = toolInput(res) as {
      kind?: string;
      asset_folder?: string;
      sequences?: number;
      name?: string;
      confidence?: string;
      reason?: string;
    };
    const name = input.name ?? brief.title;
    const reason = input.reason ?? "";

    // A kind this drive has no folder for is filed as the other kind, flagged for review.
    const project = input.kind === "project" ? kinds.includes("project") : !kinds.includes("asset");
    if (project) {
      const sequences = Math.min(10, Math.max(1, Math.round(Number(input.sequences) || 1)));
      const confidence = input.kind === "project" ? asConfidence(input.confidence) : "low";
      return { tier: "retainer", kind: "project", name, sequences, confidence, reason };
    }
    const valid = input.kind === "asset" && !!input.asset_folder && assetFolders.includes(input.asset_folder);
    return {
      tier: "retainer",
      kind: "asset",
      name,
      assetFolder: valid ? input.asset_folder! : (assetFolders[0] ?? "UNSORTED"),
      confidence: valid ? asConfidence(input.confidence) : "low",
      reason,
    };
  };
}

const asConfidence = (c: unknown): Confidence => (c === "high" ? "high" : "low");

function toolInput(res: Anthropic.Message): unknown {
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("Classifier returned no tool call");
  return block.input;
}
