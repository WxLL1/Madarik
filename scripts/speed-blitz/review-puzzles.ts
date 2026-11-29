import { parseArgs } from "node:util";
import { z } from "zod";

import {
  blitzQuestionContentSchema,
  recomputeAnswer,
  type BlitzQuestionContent,
} from "../../lib/game/speed-blitz";

/** The human-review points for a speed blitz bank item, in fixed order. */
export const BLITZ_REVIEW_CHECKLIST = [
  {
    flag: "--confirm-msa",
    requirement: "The question and its options are clean Modern Standard Arabic.",
  },
  {
    flag: "--confirm-answer",
    requirement:
      "The question text agrees with the machine metadata, the recomputed answer is mentally correct and quickly solvable, and no distractor is ambiguous.",
  },
  {
    flag: "--confirm-tier",
    requirement:
      "The content is culturally appropriate and the tier label matches the question's difficulty.",
  },
] as const;

const blitzReviewRowSchema = z.strictObject({
  id: z.number().int().positive(),
  type: z.string(),
  tier: z.number().int(),
  payload: z.unknown(),
  answer: z.string(),
  status: z.enum(["draft", "approved"]),
});

export interface ReviewableBlitz {
  readonly id: number;
  readonly content: BlitzQuestionContent;
}

/**
 * Accepts only a draft whose content passes the shared blitz contract. The
 * recomputed answer is rendered for the founder to judge — approval is the
 * only status transition this workflow performs.
 */
export function parseReviewableBlitz(input: unknown): ReviewableBlitz {
  const parsed = blitzReviewRowSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid blitz review row:\n${z.prettifyError(parsed.error)}`);
  }

  const row = parsed.data;
  if (row.status !== "draft") {
    throw new Error(
      `Blitz question ${row.id} is not a draft; it is already ${row.status}.`,
    );
  }

  let content: BlitzQuestionContent;
  try {
    content = blitzQuestionContentSchema.parse({
      type: row.type,
      tier: row.tier,
      payload: row.payload,
      answer: row.answer,
    });
  } catch (error) {
    throw new Error(`Blitz question ${row.id} has invalid content.`, {
      cause: error,
    });
  }

  return { id: row.id, content };
}

/** The machine metadata behind the question, for the founder's checklist. */
export function formatMachineMetadata(content: BlitzQuestionContent): string {
  const { payload } = content;
  switch (payload.kind) {
    case "arithmetic":
      return `العملية: ${payload.a} ${payload.op} ${payload.b}`;
    case "sequence":
      return payload.rule.kind === "arithmetic"
        ? `القاعدة: متتالية حسابية، البداية ${payload.rule.start}، الخطوة ${payload.rule.step}`
        : `القاعدة: متتالية هندسية، البداية ${payload.rule.start}، النسبة ${payload.rule.ratio}`;
    case "odd_one_out":
      return `الفئات: ${payload.categories.join("، ")}`;
    case "pattern":
      return `الدورة: ${payload.cycle.join("، ")} — العناصر المعروضة: ${payload.shownCount}`;
  }
}

/** Prints the exact content a human must judge: prompt, options, answer. */
export function formatBlitzForReview(content: BlitzQuestionContent): string[] {
  const lines: string[] = [
    `${content.type} — الدرجة ${content.tier} — ${content.payload.prompt}`,
  ];

  content.payload.options.forEach((option, index) => {
    lines.push(`${index + 1}. ${option}`);
  });

  lines.push(formatMachineMetadata(content));

  const recomputed = recomputeAnswer(content);
  lines.push(`الإجابة (المعاد حسابها): ${recomputed ?? "غير محددة"}`);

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
  "confirm-answer": { type: "boolean", default: false },
  "confirm-tier": { type: "boolean", default: false },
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

  const flags: readonly string[] = ["confirm-msa", "confirm-answer", "confirm-tier"];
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
    throw new Error("--approve requires the numeric blitz_questions id.");
  }

  const missingFlags = BLITZ_REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the question, then confirm every checklist point explicitly.`,
    );
  }

  return { help: false, mode: "approve", id };
}
