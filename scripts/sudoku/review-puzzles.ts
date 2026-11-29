import { parseArgs } from "node:util";
import { z } from "zod";

import {
  boxDimensions,
  clueCount,
  sudokuPuzzleContentSchema,
  type SudokuContent,
} from "../../lib/game/sudoku";

/** The human-review points for a sudoku bank item, in fixed order. */
export const SUDOKU_REVIEW_CHECKLIST = [
  {
    flag: "--confirm-givens",
    requirement: "Every given digit matches the displayed solution and reads cleanly.",
  },
  {
    flag: "--confirm-difficulty",
    requirement:
      "Clue count and solving effort fit the grid size and its difficulty tier.",
  },
  {
    flag: "--confirm-playability",
    requirement:
      "Solved by hand without contradictions; a satisfying, unambiguous solve path.",
  },
] as const;

const sudokuReviewRowSchema = z.strictObject({
  id: z.number().int().positive(),
  size: z.number().int(),
  payload: z.unknown(),
  solution: z.unknown(),
  status: z.enum(["draft", "approved"]),
});

export interface ReviewableSudoku {
  readonly id: number;
  readonly content: SudokuContent;
}

/**
 * Accepts only a draft whose content passes the shared sudoku contract.
 * Approval is the only status transition this workflow performs.
 */
export function parseReviewableSudoku(input: unknown): ReviewableSudoku {
  const parsed = sudokuReviewRowSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid sudoku review row:\n${z.prettifyError(parsed.error)}`);
  }

  const row = parsed.data;
  if (row.status !== "draft") {
    throw new Error(
      `Sudoku puzzle ${row.id} is not a draft; it is already ${row.status}.`,
    );
  }

  let content: SudokuContent;
  try {
    content = sudokuPuzzleContentSchema.parse({
      size: row.size,
      payload: row.payload,
      solution: row.solution,
    });
  } catch (error) {
    throw new Error(`Sudoku puzzle ${row.id} has invalid content.`, {
      cause: error,
    });
  }

  return { id: row.id, content };
}

/** Prints the exact content a human must judge, one grid row per line. */
export function formatSudokuForReview(content: SudokuContent): string[] {
  const { givens } = content.payload;
  const size = content.size;
  const { boxRows, boxCols } = boxDimensions(size);

  const layoutRow = (cellText: string, separator: string): string => {
    const cells: string[] = [];
    for (let column = 0; column < size; column += 1) {
      if (column > 0 && column % boxCols === 0) {
        cells.push(separator);
      }
      cells.push(cellText);
    }
    return cells.join(" ");
  };

  const lines: string[] = [
    `${size}×${size} (${boxRows}×${boxCols} boxes) — ${clueCount(givens)} given(s)`,
  ];

  for (let row = 0; row < size; row += 1) {
    if (row > 0 && row % boxRows === 0) {
      lines.push(layoutRow("—", "+"));
    }
    const cells: string[] = [];
    for (let column = 0; column < size; column += 1) {
      if (column > 0 && column % boxCols === 0) {
        cells.push("|");
      }
      const value = givens[row * size + column]!;
      cells.push(value === 0 ? "·" : String(value));
    }
    lines.push(cells.join(" "));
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
  "confirm-givens": { type: "boolean", default: false },
  "confirm-difficulty": { type: "boolean", default: false },
  "confirm-playability": { type: "boolean", default: false },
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

  const flags: readonly string[] = [
    "confirm-givens",
    "confirm-difficulty",
    "confirm-playability",
  ];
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
    throw new Error("--approve requires the numeric sudoku_puzzles id.");
  }

  const missingFlags = SUDOKU_REVIEW_CHECKLIST.filter(
    (item) => !values[item.flag.slice(2) as keyof typeof values],
  ).map((item) => item.flag);
  if (missingFlags.length > 0) {
    throw new Error(
      `Missing review confirmation(s): ${missingFlags.join(", ")}. Review the puzzle, then confirm every checklist point explicitly.`,
    );
  }

  return { help: false, mode: "approve", id };
}
