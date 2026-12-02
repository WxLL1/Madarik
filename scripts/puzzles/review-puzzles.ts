import { z } from "zod";
import { parseArgs } from "node:util";

import type { Puzzle } from "../../lib/game/schemas";
import { puzzleUsageSchema, type PuzzleUsage } from "./import-puzzles";
import { validatePuzzleContent } from "./validation";

/** The five human-review points from docs/PRD.md §6, in fixed order. */
export const REVIEW_CHECKLIST = [
  {
    flag: "--confirm-msa",
    requirement: "Modern Standard Arabic, no dialect-only words.",
  },
  {
    flag: "--confirm-grouping",
    requirement:
      "Every word fits exactly one group; red herrings allowed only if the true group is still unambiguous.",
  },
  {
    flag: "--confirm-labels",
    requirement: "Group labels correct and culturally neutral/appropriate.",
  },
  {
    flag: "--confirm-difficulty",
    requirement: "Difficulty ordering sensible (1 easy -> 4 hard).",
  },
  {
    flag: "--confirm-safety",
    requirement: "No offensive, political, or religiously sensitive content.",
  },
] as const;

const reviewPuzzleRowSchema = z.strictObject({
  id: z.uuid(),
  type: z.literal("word_connections"),
  payload: z.unknown(),
  status: z.enum(["draft", "approved"]),
  usage: puzzleUsageSchema.default("daily"),
  publish_date: z.iso.date().nullable(),
});

export type PuzzleReviewRow = z.infer<typeof reviewPuzzleRowSchema>;

export interface ReviewablePuzzle {
  readonly id: string;
  readonly usage: PuzzleUsage;
  readonly payload: Puzzle;
}

/**
 * Accepts only an unscheduled draft whose content passes the shared puzzle
 * contract. Approval is the only status transition this workflow performs.
 */
export function parseReviewablePuzzle(input: unknown): ReviewablePuzzle {
  const parsed = reviewPuzzleRowSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid puzzle review row:\n${z.prettifyError(parsed.error)}`);
  }

  const row = parsed.data;
  if (row.status !== "draft") {
    throw new Error(`Puzzle ${row.id} is not a draft; it is already ${row.status}.`);
  }
  if (row.publish_date !== null) {
    throw new Error(
      `Draft puzzle ${row.id} already has publish_date ${row.publish_date}; review only unscheduled drafts.`,
    );
  }

  let payload: Puzzle;
  try {
    payload = validatePuzzleContent(row.payload);
  } catch (error) {
    throw new Error(`Draft puzzle ${row.id} has invalid content.`, {
      cause: error,
    });
  }
  if (payload.id !== row.id || payload.type !== row.type) {
    throw new Error(`Draft puzzle ${row.id} does not match its payload identity.`);
  }

  return { id: row.id, usage: row.usage, payload };
}

/** Prints the exact content a human must judge, group by group. */
export function formatPuzzleForReview(puzzle: Puzzle): string[] {
  return puzzle.groups.map(
    (group) => `${group.difficulty} | ${group.label} | ${group.words.join("، ")}`,
  );
}

/** Formats a summary breakdown by usage (`bank` vs `daily`) for draft puzzles. */
export function formatPuzzleReviewSummary(
  puzzles: readonly ReviewablePuzzle[],
): string[] {
  const bankCount = puzzles.filter((entry) => entry.usage === "bank").length;
  const dailyCount = puzzles.filter((entry) => entry.usage === "daily").length;
  const lines = [
    `Draft puzzles waiting for review: ${puzzles.length} (bank: ${bankCount}, daily: ${dailyCount})`,
  ];
  for (const { id, usage, payload } of puzzles) {
    lines.push(
      `  - ${id} [${usage}]: ${payload.groups.map((group) => group.label).join(" | ")}`,
    );
  }
  return lines;
}

export type ReviewCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly mode: "list" | "summary";
      readonly usage?: PuzzleUsage;
    }
  | {
      readonly help: false;
      readonly mode: "approve";
      readonly id: string;
    };

const reviewFlagOptions = {
  help: { type: "boolean", short: "h", default: false },
  list: { type: "boolean", default: false },
  summary: { type: "boolean", default: false },
  usage: { type: "string" },
  approve: { type: "string" },
  "confirm-msa": { type: "boolean", default: false },
  "confirm-grouping": { type: "boolean", default: false },
  "confirm-labels": { type: "boolean", default: false },
  "confirm-difficulty": { type: "boolean", default: false },
  "confirm-safety": { type: "boolean", default: false },
} as const;

/**
 * The five confirmations are separate flags on purpose: one copied switch cannot
 * stand in for reviewing the five distinct points of the PRD checklist.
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

  let usage: PuzzleUsage | undefined;
  if (values.usage !== undefined) {
    const parsedUsage = puzzleUsageSchema.safeParse(values.usage);
    if (!parsedUsage.success) {
      throw new Error("--usage must be one of bank, daily.");
    }
    usage = parsedUsage.data;
  }

  const flags: readonly string[] = [
    "confirm-msa",
    "confirm-grouping",
    "confirm-labels",
    "confirm-difficulty",
    "confirm-safety",
  ];
  const anyFlagSet = flags.some((flag) => values[flag as keyof typeof values]);
  if (values.approve === undefined) {
    if (anyFlagSet) {
      throw new Error("Confirmation flags require --approve <uuid>.");
    }
    if (values.list && values.summary) {
      throw new Error("--list cannot be combined with --summary.");
    }
    return {
      help: false,
      mode: values.summary ? "summary" : "list",
      usage,
    };
  }

  if (values.list || values.summary || usage !== undefined) {
    throw new Error(
      "--list, --summary, and --usage cannot be combined with --approve.",
    );
  }

  const missingFlags = REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the puzzle, then confirm every checklist point explicitly.`,
    );
  }

  return { help: false, mode: "approve", id: values.approve };
}
