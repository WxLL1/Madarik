import { z } from "zod";

import { sudokuSizeSchema } from "@/lib/game/sudoku";

/**
 * The GET /api/games/sudoku/next response contract (PRD §5.12, §8): an
 * approved puzzle without its stored solution, the repeat indicator when the
 * player's unsolved pool is exhausted, and the server-derived unlock summary.
 */

export const sudokuSolvesCountSchema = z.strictObject({
  "4": z.number().int().min(0),
  "6": z.number().int().min(0),
  "9": z.number().int().min(0),
});

export type SudokuSolvesCount = z.infer<typeof sudokuSolvesCountSchema>;

export const sudokuUnlocksSummarySchema = z.strictObject({
  unlocked: z.strictObject({
    "4": z.boolean(),
    "6": z.boolean(),
    "9": z.boolean(),
  }),
  solves: sudokuSolvesCountSchema,
  remainingToNext: z.number().int().min(0).nullable(),
});

export type SudokuUnlocksSummary = z.infer<typeof sudokuUnlocksSummarySchema>;

export const sudokuNextPuzzleSchema = z
  .strictObject({
    id: z.number().int().positive(),
    size: sudokuSizeSchema,
    payload: z.strictObject({
      givens: z.array(z.number().int()),
    }),
  })
  .superRefine((puzzle, context) => {
    const expectedLength = puzzle.size * puzzle.size;
    if (puzzle.payload.givens.length !== expectedLength) {
      context.addIssue({
        code: "custom",
        message: `Givens must hold exactly ${expectedLength} cells`,
        path: ["payload", "givens"],
      });
      return;
    }

    const outOfRange = puzzle.payload.givens.some(
      (value) => !Number.isInteger(value) || value < 0 || value > puzzle.size,
    );
    if (outOfRange) {
      context.addIssue({
        code: "custom",
        message: `Givens values must be between 0 and ${puzzle.size}`,
        path: ["payload", "givens"],
      });
    }
  });

export type SudokuNextPuzzle = z.infer<typeof sudokuNextPuzzleSchema>;

export const sudokuNextResponseSchema = z.strictObject({
  puzzle: sudokuNextPuzzleSchema,
  repeat: z.boolean(),
  unlocks: sudokuUnlocksSummarySchema,
});

export type SudokuNextResponse = z.infer<typeof sudokuNextResponseSchema>;
