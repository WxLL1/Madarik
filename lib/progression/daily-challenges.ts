// Daily-challenge rules (PRD §5.9): one deterministic challenge per platform
// day (Asia/Riyadh), rotating by Riyadh weekday. The resolver is a pure
// function of the Riyadh civil date — never of the visitor's clock — and the
// qualification rules are the pure reference for the server-side detection in
// record_game_result (P2.2); there is no claim step.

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
] as const;

export type GameKey = (typeof GAME_KEYS)[number];

export type DailyChallengeTarget =
  | { readonly game: "sudoku"; readonly kind: "any_solve" }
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
  | { readonly game: "daily_puzzle"; readonly kind: "finish" };

/**
 * Daily-challenge rotation indexed by Riyadh weekday (0 = Sunday … 6 = Saturday):
 * Sunday sudoku, Monday N-Back, Tuesday matrix, Wednesday reverse recall,
 * Thursday logic grid, Friday Speed Blitz, Saturday the 6-stage daily puzzle.
 */
const CHALLENGE_BY_WEEKDAY: readonly DailyChallengeTarget[] = [
  { game: "sudoku", kind: "any_solve" },
  { game: "n_back", kind: "session_accuracy", minAccuracy: 80 },
  { game: "matrix", kind: "best_level", minLevel: 3 },
  { game: "reverse_recall", kind: "best_length", minLength: 5 },
  { game: "logic_grid", kind: "any_solve" },
  { game: "speed_blitz", kind: "score", minScore: 30 },
  { game: "daily_puzzle", kind: "finish" },
];

/** Resolves the day's challenge from the Riyadh civil date. */
export function getDailyChallengeForDate(date: CivilDate): DailyChallengeTarget {
  return CHALLENGE_BY_WEEKDAY[getWeekday(date)];
}

/** The per-result facts a challenge qualification can look at. */
export interface ChallengeResultFacts {
  readonly game: GameKey;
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
 * Whether a recorded result qualifies for the day's challenge. Completion is
 * detected server-side when the qualifying result lands (PRD §5.9); the
 * UNIQUE (user_id, challenge_date) constraint makes a second credit for the
 * same day impossible.
 */
export function challengeQualifiesResult(
  challenge: DailyChallengeTarget,
  facts: ChallengeResultFacts,
): boolean {
  if (facts.game !== challenge.game) {
    return false;
  }

  switch (challenge.kind) {
    case "any_solve":
    case "finish":
      // Any approved-puzzle solve, or any finished daily puzzle (win or loss).
      return true;
    case "session_accuracy":
      return (
        facts.accuracy !== undefined &&
        assertPercent(facts.accuracy, "Accuracy") >= challenge.minAccuracy
      );
    case "best_level":
      return (
        facts.bestLevel !== undefined &&
        assertPositiveInteger(facts.bestLevel, "Best level") >= challenge.minLevel
      );
    case "best_length":
      return (
        facts.bestLength !== undefined &&
        assertPositiveInteger(facts.bestLength, "Best length") >= challenge.minLength
      );
    case "score":
      return (
        facts.score !== undefined &&
        assertNonNegativeScore(facts.score) >= challenge.minScore
      );
  }
}

function assertNonNegativeScore(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("Score must be a non-negative safe integer.");
  }
  return value;
}
