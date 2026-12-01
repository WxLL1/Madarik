import { z } from "zod";

import {
  DAILY_STAGE_COUNT,
  dailyStageDifficultySchema,
  dailyStageOutcomeSchema,
} from "@/lib/game/daily-bundle";
import {
  DAILY_SELECTION_SIZE,
  MAX_DAILY_MISTAKES,
  isValidDailyFinishFacts,
} from "@/lib/game/daily-connections";
import { MATRIX_MAX_LEVEL } from "@/lib/game/matrix";
import { difficultySchema } from "@/lib/game/schemas";

/**
 * The zod input contracts of the game service routes. Everything a client
 * sends is validated here before any progression SQL runs.
 */

/** One submitted guess row: four tile difficulties in submission order. */
export const dailyGuessRowSchema = z
  .array(difficultySchema)
  .length(DAILY_SELECTION_SIZE);
export type DailyGuessRow = z.infer<typeof dailyGuessRowSchema>;

/**
 * The 6-stage daily puzzle finish payload. Every stage summary is verified
 * sequentially, and Sudoku/Logic Grid stages are re-verified server-side.
 */
export const dailyFinishSchema = z
  .strictObject({
    outcome: z.enum(["win", "loss"]),
    stages_passed: z.number().int().min(0).max(DAILY_STAGE_COUNT),
    total_mistakes: z.number().int().min(0).max(1_200),
    elapsed_ms: z.number().int().min(0).max(3_600_000).optional(),
    stages: z.array(dailyStageOutcomeSchema).length(DAILY_STAGE_COUNT),
  })
  .refine(
    (input) => {
      const passed = input.stages.filter((stage) => stage.passed).length;
      const mistakes = input.stages.reduce((sum, stage) => sum + stage.mistakes, 0);
      const indicesValid = input.stages.every((stage, index) => stage.stageIndex === index);
      const distinctGames = new Set(input.stages.map((stage) => stage.game));
      return (
        indicesValid &&
        distinctGames.size === DAILY_STAGE_COUNT &&
        passed === input.stages_passed &&
        mistakes === input.total_mistakes &&
        (input.outcome === "win"
          ? input.stages_passed === DAILY_STAGE_COUNT
          : input.stages_passed < DAILY_STAGE_COUNT)
      );
    },
    {
      message: "Daily puzzle outcome, stages, and mistakes are inconsistent",
    },
  );
export type DailyFinishInput = z.infer<typeof dailyFinishSchema>;

/**
 * The in-progress 6-stage daily draft synced server-side stage by stage so a
 * reload restores the player to the exact stage without localStorage.
 */
export const dailyDraftSchema = z
  .strictObject({
    currentStageIndex: z.number().int().min(0).max(DAILY_STAGE_COUNT - 1),
    completedStages: z.array(dailyStageOutcomeSchema).max(DAILY_STAGE_COUNT - 1),
  })
  .refine(
    (input) =>
      input.currentStageIndex === input.completedStages.length &&
      input.completedStages.every((stage, index) => stage.stageIndex === index),
    {
      message: "Daily draft currentStageIndex and completedStages are inconsistent",
    },
  );
export type DailyDraftInput = z.infer<typeof dailyDraftSchema>;

/** Server-side verification request for daily Sudoku or Logic Grid stage. */
export const dailyVerifySchema = z.discriminatedUnion("game", [
  z.strictObject({
    game: z.literal("sudoku"),
    stageIndex: z.number().int().min(0).max(DAILY_STAGE_COUNT - 1),
    difficulty: dailyStageDifficultySchema,
    grid: z.unknown(),
  }),
  z.strictObject({
    game: z.literal("logic_grid"),
    stageIndex: z.number().int().min(0).max(DAILY_STAGE_COUNT - 1),
    difficulty: dailyStageDifficultySchema,
    mapping: z.unknown(),
  }),
]);
export type DailyVerifyInput = z.infer<typeof dailyVerifySchema>;

/** Finish payload for the standalone always-available Word Connections game. */
export const wordConnectionsFinishSchema = z
  .strictObject({
    puzzle_id: z.uuid(),
    outcome: z.enum(["win", "loss"]),
    mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
    elapsed_ms: z.number().int().min(0).max(3_600_000).optional(),
    guesses: z.array(dailyGuessRowSchema).max(2 * MAX_DAILY_MISTAKES),
  })
  .refine(isValidDailyFinishFacts, {
    message: "Word connections outcome, mistakes, and guesses are inconsistent",
  });
export type WordConnectionsFinishInput = z.infer<typeof wordConnectionsFinishSchema>;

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
  challenge_token: z.string().min(1),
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
