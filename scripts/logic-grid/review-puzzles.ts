import { parseArgs } from "node:util";
import { z } from "zod";

import { logicPuzzleContentSchema, type LogicContent } from "../../lib/game/logic-grid";

/** The human-review points for a logic grid bank item, in fixed order. */
export const LOGIC_REVIEW_CHECKLIST = [
  {
    flag: "--confirm-msa",
    requirement:
      "Clues are Modern Standard Arabic, unambiguous, and grammatically clean.",
  },
  {
    flag: "--confirm-solvable",
    requirement:
      "A human solver can derive the unique solution step by step from the clues alone.",
  },
  {
    flag: "--confirm-fit",
    requirement:
      "Labels and items are culturally appropriate, and every clue text matches its machine relation.",
  },
] as const;

const logicReviewRowSchema = z.strictObject({
  id: z.number().int().positive(),
  size: z.number().int(),
  payload: z.unknown(),
  solution: z.unknown(),
  xp_reward: z.number().int(),
  status: z.enum(["draft", "approved"]),
});

export interface ReviewableLogic {
  readonly id: number;
  readonly content: LogicContent;
}

/**
 * Accepts only a draft whose content passes the shared logic grid contract
 * (including every clue holding on the stored solution). Approval is the only
 * status transition this workflow performs.
 */
export function parseReviewableLogic(input: unknown): ReviewableLogic {
  const parsed = logicReviewRowSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid logic review row:\n${z.prettifyError(parsed.error)}`);
  }

  const row = parsed.data;
  if (row.status !== "draft") {
    throw new Error(
      `Logic puzzle ${row.id} is not a draft; it is already ${row.status}.`,
    );
  }

  let content: LogicContent;
  try {
    content = logicPuzzleContentSchema.parse({
      size: row.size,
      payload: row.payload,
      solution: row.solution,
    });
  } catch (error) {
    throw new Error(`Logic puzzle ${row.id} has invalid content.`, {
      cause: error,
    });
  }

  return { id: row.id, content };
}

/** Prints the exact content a human must judge: categories, clues, solution. */
export function formatLogicForReview(content: LogicContent): string[] {
  const lines: string[] = [
    `${content.size}×${content.size} — ${content.payload.title} — ${content.payload.clues.length} clue(s)`,
  ];

  for (const category of content.payload.categories) {
    lines.push(`${category.label}: ${category.items.join("، ")}`);
  }

  lines.push("البنود:");
  content.payload.clues.forEach((clue, index) => {
    lines.push(`${index + 1}. ${clue.text} [${clue.relation.kind}]`);
  });

  lines.push("الحل:");
  const [primary, ...rest] = content.payload.categories;
  for (let primaryIndex = 0; primaryIndex < content.size; primaryIndex += 1) {
    const attributes = rest
      .map((category, categoryOffset) => {
        const itemIndex = content.solution[categoryOffset]!.indexOf(primaryIndex);
        return category.items[itemIndex]!;
      })
      .join("، ");
    lines.push(`${primary!.items[primaryIndex]!}: ${attributes}`);
  }

  return lines;
}

export type ReviewCliOptions =
  | { readonly help: true }
  | { readonly help: false; readonly mode: "list" }
  | {
      readonly help: false;
      readonly mode: "approve";
      readonly id: number;
    };

const reviewFlagOptions = {
  help: { type: "boolean", short: "h", default: false },
  list: { type: "boolean", default: false },
  approve: { type: "string" },
  "confirm-msa": { type: "boolean", default: false },
  "confirm-solvable": { type: "boolean", default: false },
  "confirm-fit": { type: "boolean", default: false },
} as const;

/**
 * The three confirmations are separate flags on purpose: one copied switch
 * cannot stand in for reviewing the distinct human-review points.
 */
export function parseReviewCliArgs(args: readonly string[]): ReviewCliOptions {
  const { values } = parseArgs({
    args,
    options: reviewFlagOptions,
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const flags: readonly string[] = ["confirm-msa", "confirm-solvable", "confirm-fit"];
  const anyFlagSet = flags.some((flag) => values[flag as keyof typeof values]);
  if (values.approve === undefined) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <id>.");
    }
    return { help: false, mode: "list" };
  }

  if (values.list) {
    throw new Error("--list cannot be combined with --approve.");
  }

  const id = Number(values.approve);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("--approve requires the numeric logic_puzzles id.");
  }

  const missingFlags = LOGIC_REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the puzzle, then confirm every checklist point explicitly.`,
    );
  }

  return { help: false, mode: "approve", id };
}
