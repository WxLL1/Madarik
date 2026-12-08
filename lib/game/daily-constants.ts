/**
 * Schema-free stage constants for the 6-stage daily puzzle so lightweight UI
 * cards and attempt stores can reference `DAILY_STAGE_COUNT` without bundling
 * `lib/game/daily-bundle.ts` or Zod schemas.
 */
export const DAILY_STAGE_GAMES = [
  "word_connections",
  "matrix",
  "sudoku",
  "logic_grid",
  "n_back",
  "reverse_recall",
] as const;

export type DailyStageGame = (typeof DAILY_STAGE_GAMES)[number];

export const DAILY_STAGE_DIFFICULTIES = ["easy", "medium", "hard"] as const;

export type DailyStageDifficulty = (typeof DAILY_STAGE_DIFFICULTIES)[number];

/** Balanced alternating sequence: 2 easy, 2 medium, 2 hard with no repeats adjacent. */
export const DAILY_DIFFICULTY_SEQUENCE: readonly DailyStageDifficulty[] = [
  "easy",
  "hard",
  "medium",
  "easy",
  "hard",
  "medium",
] as const;

export const DAILY_STAGE_COUNT = 6;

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
