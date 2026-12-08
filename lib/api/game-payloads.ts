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

export const dailyFinishFields = {
  outcome: z.enum(["win", "loss"]),
  stages_passed: z.number().int().min(0).max(DAILY_STAGE_COUNT),
  total_mistakes: z.number().int().min(0).max(1_200),
  elapsed_ms: z.number().int().min(0).max(3_600_000).optional(),
  stages: z.array(dailyStageOutcomeSchema).length(DAILY_STAGE_COUNT),
};

export function hasValidDailyFinishBundle(input: {
  outcome: "win" | "loss";
  stages_passed: number;
  total_mistakes: number;
  stages: readonly {
    stageIndex: number;
    game: string;
    passed: boolean;
    mistakes: number;
  }[];
}): boolean {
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
}

/**
 * The 6-stage daily puzzle finish payload. Every stage summary is verified
 * sequentially, and Sudoku/Logic Grid stages are re-verified server-side.
 */
export const dailyFinishSchema = z
  .strictObject(dailyFinishFields)
  .refine(hasValidDailyFinishBundle, {
    message: "Daily puzzle outcome, stages, and mistakes are inconsistent",
  });
export type DailyFinishInput = z.infer<typeof dailyFinishSchema>;

export const dailyFinishRequestSchema = z
  .strictObject({
    ...dailyFinishFields,
    session_token: z.string().min(1),
  })
  .refine(hasValidDailyFinishBundle, {
    message: "Daily puzzle outcome, stages, and mistakes are inconsistent",
  });
export type DailyFinishRequestInput = z.infer<typeof dailyFinishRequestSchema>;

const dailyDraftFields = {
  currentStageIndex: z
    .number()
    .int()
    .min(0)
    .max(DAILY_STAGE_COUNT - 1),
  completedStages: z.array(dailyStageOutcomeSchema).max(DAILY_STAGE_COUNT - 1),
};

function hasValidDailyDraftOrder(input: {
  currentStageIndex: number;
  completedStages: readonly { stageIndex: number }[];
}): boolean {
  return (
    input.currentStageIndex === input.completedStages.length &&
    input.completedStages.every((stage, index) => stage.stageIndex === index)
  );
}

/**
 * The in-progress 6-stage daily draft synced server-side stage by stage so a
 * reload restores the player to the exact stage without localStorage.
 */
export const dailyDraftSchema = z
  .strictObject(dailyDraftFields)
  .refine(hasValidDailyDraftOrder, {
    message: "Daily draft currentStageIndex and completedStages are inconsistent",
  });
export type DailyDraftInput = z.infer<typeof dailyDraftSchema>;

export const dailyDraftRequestSchema = z
  .strictObject({
    ...dailyDraftFields,
    session_token: z.string().min(1),
  })
  .refine(hasValidDailyDraftOrder, {
    message: "Daily draft currentStageIndex and completedStages are inconsistent",
  });
export type DailyDraftRequestInput = z.infer<typeof dailyDraftRequestSchema>;

/** Server-side verification request for daily Sudoku or Logic Grid stage. */
export const dailyVerifySchema = z.discriminatedUnion("game", [
  z.strictObject({
    game: z.literal("sudoku"),
    stageIndex: z
      .number()
      .int()
      .min(0)
      .max(DAILY_STAGE_COUNT - 1),
    difficulty: dailyStageDifficultySchema,
    grid: z.unknown(),
  }),
  z.strictObject({
    game: z.literal("logic_grid"),
    stageIndex: z
      .number()
      .int()
      .min(0)
      .max(DAILY_STAGE_COUNT - 1),
    difficulty: dailyStageDifficultySchema,
    mapping: z.unknown(),
  }),
]);
export type DailyVerifyInput = z.infer<typeof dailyVerifySchema>;

export const wordConnectionsFinishFields = {
  puzzle_id: z.uuid(),
  outcome: z.enum(["win", "loss"]),
  mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
  elapsed_ms: z.number().int().min(0).max(3_600_000).optional(),
  guesses: z.array(dailyGuessRowSchema).max(2 * MAX_DAILY_MISTAKES),
};

/** Finish payload for the standalone always-available Word Connections game. */
export const wordConnectionsFinishSchema = z
  .strictObject(wordConnectionsFinishFields)
  .refine(isValidDailyFinishFacts, {
    message: "Word connections outcome, mistakes, and guesses are inconsistent",
  });
export type WordConnectionsFinishInput = z.infer<typeof wordConnectionsFinishSchema>;

export const wordConnectionsFinishRequestSchema = z
  .strictObject({
    ...wordConnectionsFinishFields,
    session_token: z.string().min(1),
  })
  .refine(isValidDailyFinishFacts, {
    message: "Word connections outcome, mistakes, and guesses are inconsistent",
  });
export type WordConnectionsFinishRequestInput = z.infer<
  typeof wordConnectionsFinishRequestSchema
>;

export const matrixFinishFields = {
  best_level: z.number().int().min(1).max(MATRIX_MAX_LEVEL),
};

export const matrixFinishSchema = z.strictObject(matrixFinishFields);
export type MatrixFinishInput = z.infer<typeof matrixFinishSchema>;

export const matrixFinishRequestSchema = z.strictObject({
  ...matrixFinishFields,
  session_token: z.string().min(1),
});
export type MatrixFinishRequestInput = z.infer<typeof matrixFinishRequestSchema>;

export const nBackFinishFields = {
  level: z.union([z.literal(2), z.literal(3)]),
  correct: z.number().int().min(0),
  decisions: z.number().int().min(1).max(24),
};

export function hasValidNBackCounts(input: {
  correct: number;
  decisions: number;
}): boolean {
  return input.correct <= input.decisions;
}

export const nBackFinishSchema = z
  .strictObject(nBackFinishFields)
  .refine(hasValidNBackCounts, "correct cannot exceed decisions");
export type NBackFinishInput = z.infer<typeof nBackFinishSchema>;

export const nBackFinishRequestSchema = z
  .strictObject({
    ...nBackFinishFields,
    session_token: z.string().min(1),
  })
  .refine(hasValidNBackCounts, "correct cannot exceed decisions");
export type NBackFinishRequestInput = z.infer<typeof nBackFinishRequestSchema>;

export const reverseRecallFinishFields = {
  levels_completed: z.number().int().min(0).max(6),
  best_length: z.number().int().min(3).max(9),
};

export function hasValidReverseRecallLength(input: {
  levels_completed: number;
  best_length: number;
}): boolean {
  return input.best_length === input.levels_completed + 3;
}

/**
 * Reverse recall: the sequence starts at length 3 and grows by one per
 * success (PRD §5.15), so a session that completed N levels reached length
 * 3 + N (failures repeat the length). A session with zero successes is still
 * a finished result and must be recordable, hence the +3 relation.
 */
export const reverseRecallFinishSchema = z
  .strictObject(reverseRecallFinishFields)
  .refine(hasValidReverseRecallLength, "best_length must equal levels_completed + 3");
export type ReverseRecallFinishInput = z.infer<typeof reverseRecallFinishSchema>;

export const reverseRecallFinishRequestSchema = z
  .strictObject({
    ...reverseRecallFinishFields,
    session_token: z.string().min(1),
  })
  .refine(hasValidReverseRecallLength, "best_length must equal levels_completed + 3");
export type ReverseRecallFinishRequestInput = z.infer<
  typeof reverseRecallFinishRequestSchema
>;

export const gameSessionStartSchema = z.strictObject({
  game: z.enum(["matrix", "n_back", "reverse_recall"]),
});
export type GameSessionStartInput = z.infer<typeof gameSessionStartSchema>;

export const gameSessionStartResponseSchema = z.strictObject({
  session_token: z.string().min(1),
});
export type GameSessionStartResponse = z.infer<typeof gameSessionStartResponseSchema>;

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
