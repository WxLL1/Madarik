// Daily-challenge rules (PRD §5.9): one deterministic challenge per platform
// day (Asia/Riyadh), rotating by Riyadh weekday. The resolver is a pure
// function of the Riyadh civil date — never of the visitor's clock — and the
// qualification rules are the pure reference for the server-side detection in
// record_game_result (P2.2); there is no claim step.

import { DAILY_STAGE_GAME_LABELS, type DailyStageGame } from "../game/daily-constants";
import { getWeekday, type CivilDate } from "../game/riyadh-date";

/**
 * Canonical game identifiers for game_results.game and game_progress.game.
 * Locked here so the route handlers and record_game_result SQL share one
 * vocabulary (`daily_connections` history from Phase 1 stays via imports only).
 */
export const GAME_KEYS = [
  "daily_puzzle",
  "word_connections",
  "matrix",
  "sudoku",
  "logic_grid",
  "n_back",
  "reverse_recall",
  "speed_blitz",
  "roots",
] as const;

export type GameKey = (typeof GAME_KEYS)[number];

const GAME_ARABIC_TITLES: Readonly<Record<GameKey, string>> = {
  ...DAILY_STAGE_GAME_LABELS,
  daily_puzzle: "لغز اليوم",
  speed_blitz: "التحدّي السريع",
  roots: "شبكة الجذور",
};

export function getArabicGameTitle(game: GameKey | DailyStageGame): string {
  return GAME_ARABIC_TITLES[game];
}

export type DailyChallengeTarget =
  | { readonly game: "sudoku"; readonly kind: "any_solve" }
  | { readonly game: "word_connections"; readonly kind: "any_solve" }
  | {
      readonly game: "n_back";
      readonly kind: "session_accuracy";
      readonly minAccuracy: number;
    }
  | { readonly game: "matrix"; readonly kind: "best_level"; readonly minLevel: number }
  | {
      readonly game: "reverse_recall";
      readonly kind: "best_length";
      readonly minLength: number;
    }
  | { readonly game: "logic_grid"; readonly kind: "any_solve" }
  | { readonly game: "speed_blitz"; readonly kind: "score"; readonly minScore: number }
  | { readonly game: "daily_puzzle"; readonly kind: "finish" }
  | { readonly game: "roots"; readonly kind: "any_solve" };

/**
 * Daily-challenge rotation indexed by Riyadh weekday (0 = Sunday … 6 = Saturday):
 * each day offers 2 distinct choices (E5.2), including standalone `word_connections`,
 * and completing either option awards the day's +50 XP bonus once.
 */
const CHALLENGE_CHOICES_BY_WEEKDAY: readonly (readonly [
  DailyChallengeTarget,
  DailyChallengeTarget,
])[] = [
  [
    { game: "sudoku", kind: "any_solve" },
    { game: "word_connections", kind: "any_solve" },
  ],
  [
    { game: "n_back", kind: "session_accuracy", minAccuracy: 80 },
    { game: "roots", kind: "any_solve" },
  ],
  [
    { game: "matrix", kind: "best_level", minLevel: 3 },
    { game: "word_connections", kind: "any_solve" },
  ],
  [
    { game: "reverse_recall", kind: "best_length", minLength: 5 },
    { game: "sudoku", kind: "any_solve" },
  ],
  [
    { game: "logic_grid", kind: "any_solve" },
    { game: "n_back", kind: "session_accuracy", minAccuracy: 80 },
  ],
  [
    { game: "speed_blitz", kind: "score", minScore: 30 },
    { game: "reverse_recall", kind: "best_length", minLength: 5 },
  ],
  [
    { game: "daily_puzzle", kind: "finish" },
    { game: "speed_blitz", kind: "score", minScore: 30 },
  ],
];

/** Resolves the day's two challenge choices from the Riyadh civil date (E5.2). */
export function getDailyChallengesForDate(
  date: CivilDate,
): readonly [DailyChallengeTarget, DailyChallengeTarget] {
  return CHALLENGE_CHOICES_BY_WEEKDAY[getWeekday(date)]!;
}

/** Resolves the primary challenge choice from the Riyadh civil date. */
export function getDailyChallengeForDate(date: CivilDate): DailyChallengeTarget {
  return getDailyChallengesForDate(date)[0];
}

/** The per-result facts a challenge qualification can look at. */
export interface ChallengeResultFacts {
  readonly game: GameKey;
  /** Word Connections / solve-based games: whether the puzzle was solved. */
  readonly solved?: boolean;
  /** Matrix: best level reached in the run. */
  readonly bestLevel?: number;
  /** N-Back: session accuracy in percent (0–100). */
  readonly accuracy?: number;
  /** Reverse recall: highest length completed in the session. */
  readonly bestLength?: number;
  /** Speed Blitz: final run score. */
  readonly score?: number;
}

function assertPercent(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`${label} must be between 0 and 100.`);
  }
  return value;
}

function assertPositiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive safe integer.`);
  }
  return value;
}

/**
 * Whether a recorded result qualifies for one target or any of the day's
 * challenge choices. Completion is detected server-side when the qualifying
 * result lands (PRD §5.9); the UNIQUE (user_id, challenge_date) constraint
 * makes a second credit for the same day impossible.
 */
export function challengeQualifiesResult(
  challenge: DailyChallengeTarget | readonly DailyChallengeTarget[],
  facts: ChallengeResultFacts,
): boolean {
  if (Array.isArray(challenge)) {
    return (challenge as readonly DailyChallengeTarget[]).some((option) =>
      challengeQualifiesResult(option, facts),
    );
  }

  const target = challenge as DailyChallengeTarget;
  if (facts.game !== target.game) {
    return false;
  }

  switch (target.kind) {
    case "any_solve":
      if (target.game === "word_connections" || target.game === "roots") {
        return facts.solved === true;
      }
      return facts.solved !== false;
    case "finish":
      // Any finished daily puzzle (win or loss).
      return true;
    case "session_accuracy":
      return (
        facts.accuracy !== undefined &&
        assertPercent(facts.accuracy, "Accuracy") >= target.minAccuracy
      );
    case "best_level":
      return (
        facts.bestLevel !== undefined &&
        assertPositiveInteger(facts.bestLevel, "Best level") >= target.minLevel
      );
    case "best_length":
      return (
        facts.bestLength !== undefined &&
        assertPositiveInteger(facts.bestLength, "Best length") >= target.minLength
      );
    case "score":
      return (
        facts.score !== undefined &&
        assertNonNegativeScore(facts.score) >= target.minScore
      );
  }
}

function assertNonNegativeScore(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("Score must be a non-negative safe integer.");
  }
  return value;
}
