import { parseArgs } from "node:util";
import { z } from "zod";

import {
  hasUniqueSolution,
  logicPuzzleContentSchema,
  type LogicContent,
  type LogicGridSize,
} from "../../lib/game/logic-grid";
import { collectLogicContentIssues, normalizeArabicKey } from "./validation";

export const LOGIC_APPROVE_CHUNK_SIZE = 50;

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

/**
 * Re-verifies every bank invariant (`logicPuzzleContentSchema`, exhaustive
 * `hasUniqueSolution`, Arabic hygiene checks, and clue-text ↔ relation term
 * matching) for a single draft row.
 */
export function verifyReviewableLogicItem(input: unknown): ReviewableLogic {
  const reviewable = parseReviewableLogic(input);
  const { id, content } = reviewable;

  if (!hasUniqueSolution({ size: content.size, clues: content.payload.clues })) {
    throw new Error(
      `Logic puzzle ${id} does not determine a unique solution (enumerated count ≠ 1).`,
    );
  }

  const contentIssues = collectLogicContentIssues(content);
  if (contentIssues.length > 0) {
    throw new Error(
      `Logic puzzle ${id} failed content checks:\n${contentIssues
        .map((issue) => `- [${issue.path}]: ${issue.message}`)
        .join("\n")}`,
    );
  }

  return reviewable;
}

export interface ExistingLogicTitle {
  readonly id: number;
  readonly title: string;
}

/**
 * Ensures one draft's normalized Arabic title does not collide with any
 * already-approved puzzle in `logic_puzzles` (PRD §5.13, C3.2).
 */
export function assertUniqueApprovedLogicTitle(
  item: ReviewableLogic,
  approvedTitles: readonly ExistingLogicTitle[],
): void {
  const titleKey = normalizeArabicKey(item.content.payload.title);
  const collision = approvedTitles.find(
    (row) => row.id !== item.id && normalizeArabicKey(row.title) === titleKey,
  );
  if (collision !== undefined) {
    throw new Error(
      `Duplicate normalized title "${item.content.payload.title}" already approved in logic_puzzles (id ${collision.id}).`,
    );
  }
}

/**
 * Runs an all-or-nothing pre-flight verification across an entire batch (plus
 * batch-wide duplicate id, normalized title, and content checks) before any row
 * transitions from draft to approved.
 */
export function verifyReviewableLogicBatch(
  inputs: readonly unknown[],
  existingApprovedTitles: readonly ExistingLogicTitle[] = [],
): ReviewableLogic[] {
  if (inputs.length === 0) {
    throw new Error("No draft logic puzzles are waiting for review.");
  }

  const verified: ReviewableLogic[] = [];
  const seenIds = new Set<number>();
  const seenTitles = new Map<string, number>();
  const seenContents = new Map<string, number>();

  for (const existing of existingApprovedTitles) {
    const titleKey = normalizeArabicKey(existing.title);
    if (!seenTitles.has(titleKey)) {
      seenTitles.set(titleKey, existing.id);
    }
  }

  for (const input of inputs) {
    const item = verifyReviewableLogicItem(input);
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate logic puzzle id ${item.id} in review batch.`);
    }
    seenIds.add(item.id);

    const titleKey = normalizeArabicKey(item.content.payload.title);
    const existingTitleId = seenTitles.get(titleKey);
    if (existingTitleId !== undefined && existingTitleId !== item.id) {
      throw new Error(
        `Duplicate normalized title "${item.content.payload.title}" in review batch or approved bank (ids ${existingTitleId} and ${item.id}).`,
      );
    }
    seenTitles.set(titleKey, item.id);

    const contentKey = JSON.stringify([
      item.content.size,
      item.content.payload,
      item.content.solution,
    ]);
    const existingContentId = seenContents.get(contentKey);
    if (existingContentId !== undefined) {
      throw new Error(
        `Duplicate logic puzzle content in review batch (ids ${existingContentId} and ${item.id}).`,
      );
    }
    seenContents.set(contentKey, item.id);

    verified.push(item);
  }

  return verified;
}

export interface LogicBatchSummary {
  readonly total: number;
  readonly bySize: Readonly<Record<LogicGridSize, number>>;
  readonly titles: readonly string[];
}

/** Aggregates draft counts across sizes and preserves titles in review order. */
export function summarizeLogicReviewBatch(
  items: readonly ReviewableLogic[],
): LogicBatchSummary {
  const bySize: Record<LogicGridSize, number> = { 3: 0, 4: 0 };
  const titles: string[] = [];

  for (const { content } of items) {
    bySize[content.size] += 1;
    titles.push(content.payload.title);
  }

  return {
    total: items.length,
    bySize,
    titles,
  };
}

/**
 * Formats the batch overview plus every puzzle's summary, categories, clues,
 * and solution for human review before batch approval.
 */
export function formatLogicBatchSummary(items: readonly ReviewableLogic[]): string[] {
  const summary = summarizeLogicReviewBatch(items);
  const lines: string[] = [
    `Draft logic batch summary: ${summary.total} puzzle(s) (3×3: ${summary.bySize[3]}, 4×4: ${summary.bySize[4]}).`,
  ];

  for (const item of items) {
    lines.push(`\nLogic puzzle ${item.id}`);
    lines.push(...formatLogicForReview(item.content));
  }

  return lines;
}

export interface ApproveLogicBatchDependencies {
  readonly fetchDraftRows: () => Promise<readonly unknown[]>;
  readonly fetchApprovedTitles?: () => Promise<readonly ExistingLogicTitle[]>;
  readonly approveChunk: (ids: readonly number[]) => Promise<number>;
}

export interface ApproveLogicBatchResult {
  readonly approved: number;
  readonly summary: LogicBatchSummary;
  readonly items: readonly ReviewableLogic[];
}

/**
 * Fetches all drafts, re-validates every row (schema, unique solution,
 * Arabic hygiene, clue-text ↔ relation matching, and batch uniqueness), and
 * approves in bounded chunks of LOGIC_APPROVE_CHUNK_SIZE ids. Aborts before
 * any DB mutation if any row fails verification.
 */
export async function approveLogicReviewBatch(
  dependencies: ApproveLogicBatchDependencies,
): Promise<ApproveLogicBatchResult> {
  const rawRows = await dependencies.fetchDraftRows();
  if (rawRows.length === 0) {
    return {
      approved: 0,
      summary: summarizeLogicReviewBatch([]),
      items: [],
    };
  }

  const existingApprovedTitles =
    dependencies.fetchApprovedTitles === undefined
      ? []
      : await dependencies.fetchApprovedTitles();
  const verified = verifyReviewableLogicBatch(rawRows, existingApprovedTitles);
  const summary = summarizeLogicReviewBatch(verified);
  const ids = verified.map((item) => item.id);
  let approved = 0;

  for (let offset = 0; offset < ids.length; offset += LOGIC_APPROVE_CHUNK_SIZE) {
    const chunkIds = ids.slice(offset, offset + LOGIC_APPROVE_CHUNK_SIZE);
    const updatedCount = await dependencies.approveChunk(chunkIds);
    if (updatedCount !== chunkIds.length) {
      throw new Error(
        `Batch approval mismatch: expected ${chunkIds.length} approved row(s) in chunk, got ${updatedCount}.`,
      );
    }
    approved += updatedCount;
  }

  return { approved, summary, items: verified };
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
  | { readonly help: false; readonly mode: "summary" }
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
  approve: { type: "string" },
  "approve-batch": { type: "boolean", default: false },
  "confirm-msa": { type: "boolean", default: false },
  "confirm-solvable": { type: "boolean", default: false },
  "confirm-fit": { type: "boolean", default: false },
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

  const flags: readonly string[] = ["confirm-msa", "confirm-solvable", "confirm-fit"];
  const anyFlagSet = flags.some((flag) => values[flag as keyof typeof values]);

  if (values.summary) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <id> or --approve-batch.");
    }
    return { help: false, mode: "summary" };
  }

  if (values.approve === undefined && !values["approve-batch"]) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <id> or --approve-batch.");
    }
    return { help: false, mode: "list" };
  }

  const missingFlags = LOGIC_REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the puzzle, then confirm every checklist point explicitly.`,
    );
  }

  if (values["approve-batch"]) {
    return { help: false, mode: "approve-batch" };
  }

  const id = Number(values.approve);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("--approve requires the numeric logic_puzzles id.");
  }

  return { help: false, mode: "approve", id };
}
