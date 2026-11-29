import { z } from "zod";

import {
  DAILY_SELECTION_SIZE,
  MAX_DAILY_MISTAKES,
  isValidDailyDraftFacts,
  isValidDailyFinishFacts,
} from "@/lib/game/daily-connections";
import { MATRIX_MAX_LEVEL } from "@/lib/game/matrix";
import { difficultySchema } from "@/lib/game/schemas";

/**
 * The zod input contracts of the game service routes (P2.3). These are the
 * boundaries the game engines (P4/P5) post against: everything a client sends
 * is validated here before any progression SQL runs.
 */

/** One submitted guess row: four tile difficulties in submission order. */
export const dailyGuessRowSchema = z
  .array(difficultySchema)
  .length(DAILY_SELECTION_SIZE);
export type DailyGuessRow = z.infer<typeof dailyGuessRowSchema>;

/**
 * The daily finish (PRD §5.1: the stored result carries status, guesses,
 * mistakes, and time). The engine's consistency contract is enforced here so
 * restore and share can rebuild from the stored rows: every uniform row is a
 * correct group, every non-uniform row is a mistake, a win solves all four
 * groups before the fourth mistake, and a loss spends all four.
 */
export const dailyFinishSchema = z
  .strictObject({
    outcome: z.enum(["win", "loss"]),
    mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
    elapsed_ms: z.number().int().min(0).optional(),
    guesses: z.array(dailyGuessRowSchema).max(2 * MAX_DAILY_MISTAKES),
  })
  .refine(isValidDailyFinishFacts, {
    message: "Daily outcome, mistakes, and guesses are inconsistent",
  });
export type DailyFinishInput = z.infer<typeof dailyFinishSchema>;

/**
 * The in-progress daily draft synced server-side (PRD §5.1: restore survives a
 * reload without localStorage). Terminal guesses are never drafted, so the
 * same engine contract bounds the progress at three solved groups / mistakes.
 */
export const dailyDraftSchema = z
  .strictObject({
    mistakes: z
      .number()
      .int()
      .min(0)
      .max(MAX_DAILY_MISTAKES - 1),
    guesses: z.array(dailyGuessRowSchema).max(2 * MAX_DAILY_MISTAKES),
  })
  .refine(isValidDailyDraftFacts, {
    message: "Daily draft mistakes and guesses are inconsistent",
  });
export type DailyDraftInput = z.infer<typeof dailyDraftSchema>;

export const matrixFinishSchema = z.strictObject({
  best_level: z.number().int().min(1).max(MATRIX_MAX_LEVEL),
});
export type MatrixFinishInput = z.infer<typeof matrixFinishSchema>;

export const nBackFinishSchema = z
  .strictObject({
    level: z.union([z.literal(2), z.literal(3)]),
    correct: z.number().int().min(0),
    decisions: z.number().int().min(1).max(24),
  })
  .refine(
    (input) => input.correct <= input.decisions,
    "correct cannot exceed decisions",
  );
export type NBackFinishInput = z.infer<typeof nBackFinishSchema>;

/**
 * Reverse recall: the sequence starts at length 3 and grows by one per
 * success (PRD §5.15), so a session that completed N levels reached length
 * 3 + N (failures repeat the length). A session with zero successes is still
 * a finished result and must be recordable, hence the +3 relation.
 */
export const reverseRecallFinishSchema = z
  .strictObject({
    levels_completed: z.number().int().min(0).max(6),
    best_length: z.number().int().min(3).max(9),
  })
  .refine(
    (input) => input.best_length === input.levels_completed + 3,
    "best_length must equal levels_completed + 3",
  );
export type ReverseRecallFinishInput = z.infer<typeof reverseRecallFinishSchema>;

export const sudokuSubmitSchema = z.strictObject({
  puzzle_id: z.number().int().positive(),
  solution: z.unknown(),
});
export type SudokuSubmitInput = z.infer<typeof sudokuSubmitSchema>;

export const logicSubmitSchema = z.strictObject({
  puzzle_id: z.number().int().positive(),
  mapping: z.unknown(),
});
export type LogicSubmitInput = z.infer<typeof logicSubmitSchema>;

export const blitzAnswerSchema = z.strictObject({
  run_id: z.string().uuid(),
  question_id: z.number().int().positive(),
  answer: z.string().min(1).max(200),
});
export type BlitzAnswerInput = z.infer<typeof blitzAnswerSchema>;

export const blitzFinishSchema = z.strictObject({
  run_id: z.string().uuid(),
});
export type BlitzFinishInput = z.infer<typeof blitzFinishSchema>;

export const sudokuSizeSchema = z.enum(["4", "6", "9"]);
export type SudokuSizeInput = z.infer<typeof sudokuSizeSchema>;

export const logicSizeSchema = z.enum(["3", "4"]);
export type LogicSizeInput = z.infer<typeof logicSizeSchema>;
