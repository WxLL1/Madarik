import { parseArgs } from "node:util";
import { z } from "zod";

import {
  BLITZ_QUESTION_TYPES,
  BLITZ_TIERS,
  blitzQuestionContentSchema,
  blitzTierMatchesDifficulty,
  recomputeAnswer,
  type BlitzQuestionContent,
  type BlitzQuestionTier,
  type BlitzQuestionType,
} from "../../lib/game/speed-blitz";

export const BLITZ_APPROVE_CHUNK_SIZE = 200;
export const DEFAULT_BLITZ_SAMPLE_SIZE = 12;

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

/**
 * Re-verifies every bank invariant (`blitzQuestionContentSchema`, independent
 * `recomputeAnswer`, and `blitzTierMatchesDifficulty`) for a single draft row.
 */
export function verifyReviewableBlitzItem(input: unknown): ReviewableBlitz {
  const reviewable = parseReviewableBlitz(input);
  const recomputed = recomputeAnswer(reviewable.content);
  if (recomputed !== reviewable.content.answer) {
    throw new Error(
      `Blitz question ${reviewable.id} failed independent answer recomputation (expected "${recomputed ?? "null"}", stored "${reviewable.content.answer}").`,
    );
  }
  if (!blitzTierMatchesDifficulty(reviewable.content)) {
    throw new Error(
      `Blitz question ${reviewable.id} failed tier difficulty verification (tier ${reviewable.content.tier}).`,
    );
  }
  return reviewable;
}

/**
 * Runs an all-or-nothing pre-flight verification across an entire batch before
 * any row status transitions from draft to approved.
 */
export function verifyReviewableBlitzBatch(
  inputs: readonly unknown[],
): ReviewableBlitz[] {
  if (inputs.length === 0) {
    throw new Error("No draft blitz questions are waiting for review.");
  }

  const verified: ReviewableBlitz[] = [];
  const seenIds = new Set<number>();

  for (const input of inputs) {
    const item = verifyReviewableBlitzItem(input);
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate blitz question id ${item.id} in review batch.`);
    }
    seenIds.add(item.id);
    verified.push(item);
  }

  return verified;
}

export interface BlitzBatchSummary {
  readonly total: number;
  readonly byTier: Readonly<Record<BlitzQuestionTier, number>>;
  readonly byType: Readonly<Record<BlitzQuestionType, number>>;
  readonly matrix: Readonly<
    Record<BlitzQuestionTier, Readonly<Record<BlitzQuestionType, number>>>
  >;
  readonly oddOneOutCategories: readonly string[];
}

function emptyTypeCounts(): Record<BlitzQuestionType, number> {
  return {
    arithmetic: 0,
    sequence: 0,
    odd_one_out: 0,
    pattern: 0,
  };
}

/** Aggregates draft counts across tiers, question types, and odd-one-out pools. */
export function summarizeBlitzReviewBatch(
  items: readonly ReviewableBlitz[],
): BlitzBatchSummary {
  const byTier: Record<BlitzQuestionTier, number> = { 1: 0, 2: 0, 3: 0 };
  const byType = emptyTypeCounts();
  const matrix: Record<BlitzQuestionTier, Record<BlitzQuestionType, number>> = {
    1: emptyTypeCounts(),
    2: emptyTypeCounts(),
    3: emptyTypeCounts(),
  };
  const categories = new Set<string>();

  for (const { content } of items) {
    byTier[content.tier] += 1;
    byType[content.type] += 1;
    matrix[content.tier][content.type] += 1;

    if (content.payload.kind === "odd_one_out") {
      for (const category of content.payload.categories) {
        categories.add(category);
      }
    }
  }

  return {
    total: items.length,
    byTier,
    byType,
    matrix,
    oddOneOutCategories: [...categories].sort(),
  };
}

/**
 * Selects a balanced review sample across every (tier, type) bucket via
 * deterministic round-robin so batch review covers every category and tier.
 */
export function selectBlitzReviewSample(
  items: readonly ReviewableBlitz[],
  sampleSize: number = DEFAULT_BLITZ_SAMPLE_SIZE,
): ReviewableBlitz[] {
  if (sampleSize < 1 || items.length === 0) {
    return [];
  }

  const buckets = new Map<string, ReviewableBlitz[]>();
  for (const tier of BLITZ_TIERS) {
    for (const type of BLITZ_QUESTION_TYPES) {
      buckets.set(`${tier}:${type}`, []);
    }
  }

  for (const item of items) {
    buckets.get(`${item.content.tier}:${item.content.type}`)?.push(item);
  }

  const sample: ReviewableBlitz[] = [];
  let cursor = 0;
  while (sample.length < sampleSize) {
    let addedInPass = false;
    for (const bucket of buckets.values()) {
      const candidate = bucket[cursor];
      if (candidate !== undefined) {
        sample.push(candidate);
        addedInPass = true;
        if (sample.length >= sampleSize) {
          break;
        }
      }
    }
    if (!addedInPass) {
      break;
    }
    cursor += 1;
  }

  return sample;
}

/** Formats the tier/type totals and category list of a batch summary. */
export function formatBlitzBatchSummaryLines(summary: BlitzBatchSummary): string[] {
  const lines: string[] = [
    `Draft blitz batch summary: ${summary.total} question(s).`,
    ...BLITZ_TIERS.map((tier) => {
      const counts = summary.matrix[tier];
      const breakdown = BLITZ_QUESTION_TYPES.map(
        (type) => `${type}=${counts[type]}`,
      ).join(", ");
      return `  Tier ${tier}: ${summary.byTier[tier]} (${breakdown})`;
    }),
  ];

  if (summary.oddOneOutCategories.length > 0) {
    lines.push(
      `  Odd-one-out categories (${summary.oddOneOutCategories.length}): ${summary.oddOneOutCategories.join("، ")}`,
    );
  }

  return lines;
}

/** Formats a batch breakdown and stratified sample preview for human review. */
export function formatBlitzBatchSummary(
  items: readonly ReviewableBlitz[],
  sampleSize: number = DEFAULT_BLITZ_SAMPLE_SIZE,
): string[] {
  const summary = summarizeBlitzReviewBatch(items);
  const lines = formatBlitzBatchSummaryLines(summary);

  const sample = selectBlitzReviewSample(items, sampleSize);
  if (sample.length > 0) {
    lines.push(`\nReview sample (${sample.length} of ${summary.total}):`);
    for (const item of sample) {
      lines.push(`\nBlitz question ${item.id}`);
      lines.push(...formatBlitzForReview(item.content));
    }
  }

  return lines;
}

export interface ApproveBlitzBatchDependencies {
  readonly fetchDraftRows: () => Promise<readonly unknown[]>;
  readonly approveChunk: (ids: readonly number[]) => Promise<number>;
}

export interface ApproveBlitzBatchResult {
  readonly approved: number;
  readonly summary: BlitzBatchSummary;
  readonly sample: readonly ReviewableBlitz[];
}

/**
 * Fetches all drafts, re-validates every single row (`blitzQuestionContentSchema`
 * + `recomputeAnswer` + `blitzTierMatchesDifficulty`), and approves in bounded
 * chunks of BLITZ_APPROVE_CHUNK_SIZE ids. Aborts before any DB mutation if
 * any row fails validation.
 */
export async function approveBlitzReviewBatch(
  dependencies: ApproveBlitzBatchDependencies,
  sampleSize: number = DEFAULT_BLITZ_SAMPLE_SIZE,
): Promise<ApproveBlitzBatchResult> {
  const rawRows = await dependencies.fetchDraftRows();
  if (rawRows.length === 0) {
    return {
      approved: 0,
      summary: summarizeBlitzReviewBatch([]),
      sample: [],
    };
  }

  const verified = verifyReviewableBlitzBatch(rawRows);
  const summary = summarizeBlitzReviewBatch(verified);
  const sample = selectBlitzReviewSample(verified, sampleSize);

  const ids = verified.map((item) => item.id);
  let approved = 0;

  for (let offset = 0; offset < ids.length; offset += BLITZ_APPROVE_CHUNK_SIZE) {
    const chunkIds = ids.slice(offset, offset + BLITZ_APPROVE_CHUNK_SIZE);
    const updatedCount = await dependencies.approveChunk(chunkIds);
    if (updatedCount !== chunkIds.length) {
      throw new Error(
        `Batch approval mismatch: expected ${chunkIds.length} approved row(s) in chunk, got ${updatedCount}.`,
      );
    }
    approved += updatedCount;
  }

  return { approved, summary, sample };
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
  | { readonly help: false; readonly mode: "summary"; readonly sampleSize: number }
  | {
      readonly help: false;
      readonly mode: "approve";
      readonly id: number;
    }
  | { readonly help: false; readonly mode: "approve-batch" };

const reviewFlagOptions = {
  help: { type: "boolean", short: "h", default: false },
  list: { type: "boolean", default: false },
  summary: { type: "boolean", default: false },
  sample: { type: "string" },
  approve: { type: "string" },
  "approve-batch": { type: "boolean", default: false },
  "confirm-msa": { type: "boolean", default: false },
  "confirm-answer": { type: "boolean", default: false },
  "confirm-tier": { type: "boolean", default: false },
} as const;

/**
 * The three confirmations are separate flags on purpose: one copied switch
 * cannot stand in for reviewing the distinct human-review points, for both
 * individual and batch approvals.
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

  if (values.list && values.approve !== undefined) {
    throw new Error("--list cannot be combined with --approve.");
  }

  const modeCount =
    Number(values.list) +
    Number(values.summary) +
    Number(values.approve !== undefined) +
    Number(values["approve-batch"]);
  if (modeCount > 1) {
    throw new Error(
      "Choose only one mode: --list, --summary, --approve <id>, or --approve-batch.",
    );
  }

  if (values.sample !== undefined && !values.summary) {
    throw new Error("--sample requires --summary.");
  }

  const flags: readonly string[] = ["confirm-msa", "confirm-answer", "confirm-tier"];
  const anyFlagSet = flags.some((flag) => values[flag as keyof typeof values]);

  if (values.summary) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <id> or --approve-batch.");
    }
    const sampleSize =
      values.sample === undefined ? DEFAULT_BLITZ_SAMPLE_SIZE : Number(values.sample);
    if (!Number.isSafeInteger(sampleSize) || sampleSize < 1 || sampleSize > 100) {
      throw new Error("--sample must be a positive integer of at most 100.");
    }
    return { help: false, mode: "summary", sampleSize };
  }

  if (values.approve === undefined && !values["approve-batch"]) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <id> or --approve-batch.");
    }
    return { help: false, mode: "list" };
  }

  const missingFlags = BLITZ_REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the question, then confirm every checklist point explicitly.`,
    );
  }

  if (values["approve-batch"]) {
    return { help: false, mode: "approve-batch" };
  }

  const id = Number(values.approve);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("--approve requires the numeric blitz_questions id.");
  }

  return { help: false, mode: "approve", id };
}
