// XP rules (PRD §5.7): the pure reference for the per-event XP table and the
// 1,000/day cap. The client never sends XP; the atomic record_game_result SQL
// function (P2.2) computes the award server-side and records what was actually
// granted in game_results.xp_awarded.

import type { SudokuSize } from "./adaptive";

/** PRD §5.7: 1,000 XP per user per platform day, enforced server-side. */
export const DAILY_XP_CAP = 1_000;

export const DAILY_LOSS_XP = 20;
export const WORD_CONNECTIONS_LOSS_XP = 20;
export const ROOTS_WIN_BASE_XP = 100;
export const ROOTS_LOSS_BASE_XP = 20;
export const DAILY_CHALLENGE_XP = 50;

/** PRD §5.7: fixed solve XP per sudoku grid size. */
export const SUDOKU_SOLVE_XP: Readonly<Record<SudokuSize, number>> = {
  4: 40,
  6: 80,
  9: 150,
};

/** N-Back completion bonus, added after the per-response XP (capped at 150). */
export const NBACK_COMPLETION_BONUS_XP = 25;
export const NBACK_RESPONSE_XP_CAP = 150;

/** Reverse-recall session bonus, added after 10 XP per completed level. */
export const REVERSE_RECALL_SESSION_BONUS_XP = 50;

/** Blitz run XP rebalance (E5.2): 15 + round(score / 3) + 25 when max combo >= 10. */
export const BLITZ_XP_BASE = 15;
export const BLITZ_XP_SCORE_DIVISOR = 3;
export const BLITZ_XP_COMBO_MIN = 10;
export const BLITZ_XP_COMBO_BONUS = 25;

function assertNonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

/** Word Connections win: 100 − 10 × mistakes, floored at 40. */
export function wordConnectionsWinXp(mistakes: number): number {
  assertNonNegativeInteger(mistakes, "Mistakes");
  return Math.max(40, 100 - 10 * mistakes);
}

/** Roots & Derivation: win awards 100 - 10 * mistakes (min 70); loss awards 20 + 15 * stagesPassed. */
export function rootsSessionXp(
  outcome: "win" | "loss",
  stagesPassed: number,
  mistakes: number,
): number {
  assertNonNegativeInteger(stagesPassed, "Stages passed");
  assertNonNegativeInteger(mistakes, "Mistakes");
  if (stagesPassed > 3) {
    throw new RangeError("Stages passed must be between 0 and 3.");
  }
  if (mistakes > 3) {
    throw new RangeError("Mistakes must be between 0 and 3.");
  }
  if (outcome === "win") {
    return Math.max(70, ROOTS_WIN_BASE_XP - 10 * mistakes);
  }
  return ROOTS_LOSS_BASE_XP + 15 * stagesPassed;
}

/** 6-stage daily puzzle XP: 20 + 25 × stagesPassed + 30 completion bonus (20–200). */
export function dailyPuzzleXp(stagesPassed: number): number {
  assertNonNegativeInteger(stagesPassed, "Stages passed");
  if (stagesPassed > 6) {
    throw new RangeError("Stages passed must be between 0 and 6.");
  }
  return 20 + 25 * stagesPassed + (stagesPassed === 6 ? 30 : 0);
}

/** Visual Matrix run: 10 × the best level reached in the run. */
export function matrixRunXp(bestLevel: number): number {
  if (!Number.isSafeInteger(bestLevel) || bestLevel < 1) {
    throw new RangeError("Best level must be a positive safe integer.");
  }
  return 10 * bestLevel;
}

/** Logic Grid solve: the per-puzzle xp_reward held in logic_puzzles (50/90). */
export function logicSolveXp(xpReward: number): number {
  if (!Number.isSafeInteger(xpReward) || xpReward < 1) {
    throw new RangeError("Logic XP reward must be a positive safe integer.");
  }
  return xpReward;
}

/**
 * N-Back session: 5 × correct responses capped at 150, plus the 25 completion
 * bonus (max 175) when at least 10 decisions were recorded; 0 otherwise.
 */
export function nBackSessionXp(correctResponses: number, decisions = 10): number {
  assertNonNegativeInteger(correctResponses, "Correct responses");
  assertNonNegativeInteger(decisions, "Decisions");
  if (decisions < 10) {
    return 0;
  }
  return (
    Math.min(NBACK_RESPONSE_XP_CAP, 5 * correctResponses) + NBACK_COMPLETION_BONUS_XP
  );
}

/**
 * Reverse-recall session: 10 × levels completed + the 50 session bonus when at
 * least one level is completed (0 XP when 0 levels are completed).
 */
export function reverseRecallSessionXp(levelsCompleted: number): number {
  assertNonNegativeInteger(levelsCompleted, "Levels completed");
  if (levelsCompleted === 0) {
    return 0;
  }
  return 10 * levelsCompleted + REVERSE_RECALL_SESSION_BONUS_XP;
}

/**
 * Speed Blitz run (E5.2): 15 + round(score / 3) + 25 when max combo >= 10
 * (0 XP for a scoreless run to prevent instant early-end farming).
 */
export function blitzRunXp(score: number, maxCombo: number): number {
  assertNonNegativeInteger(score, "Score");
  assertNonNegativeInteger(maxCombo, "Max combo");
  if (score === 0) {
    return 0;
  }
  return (
    BLITZ_XP_BASE +
    Math.round(score / BLITZ_XP_SCORE_DIVISOR) +
    (maxCombo >= BLITZ_XP_COMBO_MIN ? BLITZ_XP_COMBO_BONUS : 0)
  );
}

/**
 * The daily-cap gate: awards as much of the requested XP as the day's
 * remaining headroom allows. PRD §5.7 ("results always record what was
 * actually awarded") means an over-cap event is partially awarded, never
 * rejected, and never paid out the next day.
 */
export function applyDailyXpCap(requestedXp: number, awardedToday: number): number {
  assertNonNegativeInteger(requestedXp, "Requested XP");
  assertNonNegativeInteger(awardedToday, "XP awarded today");
  return Math.max(0, Math.min(requestedXp, DAILY_XP_CAP - awardedToday));
}
