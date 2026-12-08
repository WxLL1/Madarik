import { z } from "zod";

import {
  DAILY_DIFFICULTY_SEQUENCE,
  DAILY_STAGE_COUNT,
  DAILY_STAGE_DIFFICULTIES,
  DAILY_STAGE_GAMES,
  type DailyStageDifficulty,
  type DailyStageGame,
} from "./daily-constants";
import { logicPayloadSchema, logicSizeSchema } from "./logic-grid";
import { NBACK_SYMBOLS } from "./n-back";
import { civilDateSchema } from "./civil-date-schema";
import { addCivilDays, type CivilDate } from "./riyadh-date";
import { puzzleSchema } from "./schemas";
import type { RandomSource } from "./shuffle";

export {
  DAILY_DIFFICULTY_SEQUENCE,
  DAILY_STAGE_COUNT,
  DAILY_STAGE_DIFFICULTIES,
  DAILY_STAGE_GAMES,
  type DailyStageDifficulty,
  type DailyStageGame,
};

export const DAILY_STAGE_GAME_LABELS: Readonly<Record<DailyStageGame, string>> = {
  word_connections: "الربط اللغوي",
  matrix: "ذاكرة المصفوفة",
  sudoku: "سودوكو",
  logic_grid: "الألغاز المنطقية",
  n_back: "N-Back",
  reverse_recall: "الاستدعاء العكسي",
};

export const DAILY_STAGE_DIFFICULTY_LABELS: Readonly<
  Record<DailyStageDifficulty, string>
> = {
  easy: "سهل",
  medium: "متوسط",
  hard: "صعب",
};

export const DAILY_WORD_CONNECTIONS_MISTAKES: Readonly<
  Record<DailyStageDifficulty, 3 | 4 | 5>
> = {
  easy: 5,
  medium: 4,
  hard: 3,
};

export interface DailyMatrixStageConfig {
  readonly gridSize: 3 | 4 | 5;
  readonly tileCount: 9 | 16 | 25;
  readonly litCount: 4 | 6 | 8;
  readonly maxAttempts: 2 | 3;
}

export const DAILY_MATRIX_STAGE_CONFIG: Readonly<
  Record<DailyStageDifficulty, DailyMatrixStageConfig>
> = {
  easy: { gridSize: 3, tileCount: 9, litCount: 4, maxAttempts: 3 },
  medium: { gridSize: 4, tileCount: 16, litCount: 6, maxAttempts: 3 },
  hard: { gridSize: 5, tileCount: 25, litCount: 8, maxAttempts: 2 },
};

export interface DailySudokuStageConfig {
  readonly size: 4 | 6;
  readonly difficulty: 1 | 3;
}

export const DAILY_SUDOKU_STAGE_CONFIG: Readonly<
  Record<DailyStageDifficulty, DailySudokuStageConfig>
> = {
  easy: { size: 4, difficulty: 1 },
  medium: { size: 6, difficulty: 1 },
  hard: { size: 6, difficulty: 3 },
};

export interface DailyLogicStageConfig {
  readonly size: 3 | 4;
}

export const DAILY_LOGIC_STAGE_CONFIG: Readonly<
  Record<DailyStageDifficulty, DailyLogicStageConfig>
> = {
  easy: { size: 3 },
  medium: { size: 3 },
  hard: { size: 4 },
};

export interface DailyNBackStageConfig {
  readonly level: 2 | 3;
  readonly stepCount: 12 | 16 | 18;
  readonly targetCount: 3 | 4;
  readonly passAccuracy: 70 | 75;
}

export const DAILY_NBACK_STAGE_CONFIG: Readonly<
  Record<DailyStageDifficulty, DailyNBackStageConfig>
> = {
  easy: { level: 2, stepCount: 12, targetCount: 3, passAccuracy: 70 },
  medium: { level: 2, stepCount: 16, targetCount: 4, passAccuracy: 75 },
  hard: { level: 3, stepCount: 18, targetCount: 4, passAccuracy: 75 },
};

export interface DailyReverseRecallStageConfig {
  readonly length: 4 | 5 | 6;
  readonly maxAttempts: 2 | 3;
}

export const DAILY_REVERSE_RECALL_STAGE_CONFIG: Readonly<
  Record<DailyStageDifficulty, DailyReverseRecallStageConfig>
> = {
  easy: { length: 4, maxAttempts: 3 },
  medium: { length: 5, maxAttempts: 3 },
  hard: { length: 6, maxAttempts: 2 },
};

export interface DailyPlanSlot {
  readonly stageIndex: number;
  readonly game: DailyStageGame;
  readonly difficulty: DailyStageDifficulty;
}

/**
 * Deterministic pure PRNG (FNV-1a seed + Mulberry32) so both client tests and
 * server generators share an identical React/Next/Node-free implementation.
 */
export function createSeededRandom(seed: string): RandomSource {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Produces the deterministic 6-stage daily gauntlet schedule for a Riyadh day:
 * all 6 games appear once, difficulties alternate across 2 easy / 2 medium / 2 hard.
 */
export function buildDailyStagePlan(puzzleDate: CivilDate): readonly DailyPlanSlot[] {
  addCivilDays(puzzleDate, 0);
  const random = createSeededRandom(`daily-plan:${puzzleDate}`);
  const games = [...DAILY_STAGE_GAMES];

  for (let index = games.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [games[index], games[swapIndex]] = [games[swapIndex]!, games[index]!];
  }

  return games.map((game, stageIndex) => ({
    stageIndex,
    game,
    difficulty: DAILY_DIFFICULTY_SEQUENCE[stageIndex]!,
  }));
}

export const dailyStageGameSchema = z.enum(DAILY_STAGE_GAMES);
export const dailyStageDifficultySchema = z.enum(DAILY_STAGE_DIFFICULTIES);

const stageIndexSchema = z
  .number()
  .int()
  .min(0)
  .max(DAILY_STAGE_COUNT - 1);

export const dailyWordConnectionsStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("word_connections"),
  difficulty: dailyStageDifficultySchema,
  maxMistakes: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  puzzle: puzzleSchema,
});

export const dailyMatrixStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("matrix"),
  difficulty: dailyStageDifficultySchema,
  gridSize: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  litCount: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  maxAttempts: z.union([z.literal(2), z.literal(3)]),
  patterns: z
    .array(z.array(z.number().int().min(0).max(24)).min(4).max(8))
    .min(2)
    .max(3),
});

export const dailySudokuStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("sudoku"),
  difficulty: dailyStageDifficultySchema,
  size: z.union([z.literal(4), z.literal(6)]),
  sudokuDifficulty: z.union([z.literal(1), z.literal(3)]),
  givens: z.array(z.number().int().min(0).max(6)).min(16).max(36),
});

export const dailyLogicStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("logic_grid"),
  difficulty: dailyStageDifficultySchema,
  puzzleId: z.number().int().positive(),
  size: logicSizeSchema,
  title: z.string().min(1),
  payload: logicPayloadSchema,
});

export const dailyNBackStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("n_back"),
  difficulty: dailyStageDifficultySchema,
  level: z.union([z.literal(2), z.literal(3)]),
  stepCount: z.union([z.literal(12), z.literal(16), z.literal(18)]),
  targetCount: z.union([z.literal(3), z.literal(4)]),
  passAccuracy: z.union([z.literal(70), z.literal(75)]),
  sequence: z.array(z.enum(NBACK_SYMBOLS)).min(12).max(18),
});

export const dailyReverseRecallStageSchema = z.object({
  stageIndex: stageIndexSchema,
  game: z.literal("reverse_recall"),
  difficulty: dailyStageDifficultySchema,
  length: z.union([z.literal(4), z.literal(5), z.literal(6)]),
  maxAttempts: z.union([z.literal(2), z.literal(3)]),
  sequences: z
    .array(z.array(z.number().int().min(0).max(9)).min(4).max(6))
    .min(2)
    .max(3),
});

export const dailyStageSchema = z.discriminatedUnion("game", [
  dailyWordConnectionsStageSchema,
  dailyMatrixStageSchema,
  dailySudokuStageSchema,
  dailyLogicStageSchema,
  dailyNBackStageSchema,
  dailyReverseRecallStageSchema,
]);

export type DailyStage = z.infer<typeof dailyStageSchema>;
export type DailyWordConnectionsStage = z.infer<typeof dailyWordConnectionsStageSchema>;
export type DailyMatrixStage = z.infer<typeof dailyMatrixStageSchema>;
export type DailySudokuStage = z.infer<typeof dailySudokuStageSchema>;
export type DailyLogicStage = z.infer<typeof dailyLogicStageSchema>;
export type DailyNBackStage = z.infer<typeof dailyNBackStageSchema>;
export type DailyReverseRecallStage = z.infer<typeof dailyReverseRecallStageSchema>;

export const dailyBundlePayloadSchema = z.object({
  number: z.number().int().min(1),
  date: civilDateSchema,
  stages: z.array(dailyStageSchema).length(DAILY_STAGE_COUNT),
});

export type DailyBundlePayload = z.infer<typeof dailyBundlePayloadSchema>;

/** Summary persisted inside `game_results.payload.stages` (no solution proofs). */
export const dailyStageSummarySchema = z.object({
  stageIndex: stageIndexSchema,
  game: dailyStageGameSchema,
  difficulty: dailyStageDifficultySchema,
  passed: z.boolean(),
  mistakes: z.number().int().min(0).max(200),
  timeMs: z.number().int().min(0).max(3_600_000),
});

export type DailyStageSummary = z.infer<typeof dailyStageSummarySchema>;

/** Completed stage sent by the client to drafts and `/finish` (carries proof for server stages). */
export const dailyStageOutcomeSchema = dailyStageSummarySchema.extend({
  sudokuSolution: z.array(z.number().int().min(1).max(6)).min(16).max(36).optional(),
  logicSolution: z
    .array(z.array(z.number().int().min(0).max(3)).min(3).max(4))
    .min(2)
    .max(3)
    .optional(),
});

export type DailyStageOutcome = z.infer<typeof dailyStageOutcomeSchema>;

export function stripDailyStageProofs(
  stages: readonly DailyStageOutcome[],
): DailyStageSummary[] {
  return stages.map(({ stageIndex, game, difficulty, passed, mistakes, timeMs }) => ({
    stageIndex,
    game,
    difficulty,
    passed,
    mistakes,
    timeMs,
  }));
}

export interface DailyBundleDraftFacts {
  readonly currentStageIndex: number;
  readonly completedStages: readonly DailyStageSummary[];
}

export function isValidDailyBundleDraft(
  draft: DailyBundleDraftFacts,
  puzzleDate: CivilDate,
): boolean {
  if (
    !Number.isInteger(draft.currentStageIndex) ||
    draft.currentStageIndex < 0 ||
    draft.currentStageIndex >= DAILY_STAGE_COUNT ||
    draft.completedStages.length > DAILY_STAGE_COUNT - 1 ||
    draft.currentStageIndex !== draft.completedStages.length
  ) {
    return false;
  }

  const plan = buildDailyStagePlan(puzzleDate);
  return draft.completedStages.every((stage, index) => {
    const slot = plan[index];
    return (
      slot !== undefined &&
      stage.stageIndex === slot.stageIndex &&
      stage.game === slot.game &&
      stage.difficulty === slot.difficulty
    );
  });
}

export interface DailyBundleFinishFacts {
  readonly outcome: "win" | "loss";
  readonly stagesPassed: number;
  readonly totalMistakes: number;
  readonly stages: readonly DailyStageSummary[];
}

export function isValidDailyBundleFinish(
  facts: DailyBundleFinishFacts,
  puzzleDate: CivilDate,
): boolean {
  if (facts.stages.length !== DAILY_STAGE_COUNT) {
    return false;
  }

  const plan = buildDailyStagePlan(puzzleDate);
  let passedCount = 0;
  let mistakeSum = 0;

  for (let index = 0; index < DAILY_STAGE_COUNT; index += 1) {
    const stage = facts.stages[index];
    const slot = plan[index];
    if (
      !stage ||
      !slot ||
      stage.stageIndex !== slot.stageIndex ||
      stage.game !== slot.game ||
      stage.difficulty !== slot.difficulty
    ) {
      return false;
    }
    if (stage.passed) {
      passedCount += 1;
    }
    mistakeSum += stage.mistakes;
  }

  if (passedCount !== facts.stagesPassed || mistakeSum !== facts.totalMistakes) {
    return false;
  }

  return facts.outcome === "win"
    ? facts.stagesPassed === DAILY_STAGE_COUNT
    : facts.stagesPassed < DAILY_STAGE_COUNT;
}

export type DailyMedalTier = "flawless" | "gold" | "silver" | "bronze" | "none";

export interface DailyMedalInfo {
  readonly tier: DailyMedalTier;
  readonly label: string;
}

/**
 * Resolves the tiered completion medal (E5.1) for a finished 6-stage daily
 * bundle: `3–4/6` Bronze, `5/6` Silver, `6/6` Gold, `6/6` zero mistakes
 * Flawless; `0–2/6` calm completion state.
 */
export function resolveDailyMedal(
  stagesPassed: number,
  totalMistakes: number,
): DailyMedalInfo {
  if (
    !Number.isSafeInteger(stagesPassed) ||
    stagesPassed < 0 ||
    stagesPassed > DAILY_STAGE_COUNT
  ) {
    throw new RangeError("Stages passed must be an integer between 0 and 6.");
  }
  if (!Number.isSafeInteger(totalMistakes) || totalMistakes < 0) {
    throw new RangeError("Total mistakes must be a non-negative safe integer.");
  }

  if (stagesPassed === DAILY_STAGE_COUNT) {
    return totalMistakes === 0
      ? { tier: "flawless", label: "وسام الإتقان" }
      : { tier: "gold", label: "الميدالية الذهبية" };
  }
  if (stagesPassed === 5) {
    return { tier: "silver", label: "الميدالية الفضية" };
  }
  if (stagesPassed >= 3) {
    return { tier: "bronze", label: "الميدالية البرونزية" };
  }
  return { tier: "none", label: "أنهيت جولة اليوم" };
}
