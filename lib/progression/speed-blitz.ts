// Speed Blitz rules (PRD §5.16): fixed 90-second runs, points per question by
// tier, a combo that follows consecutive correct answers, and a question tier
// that follows the live combo. The server recomputes every value from
// validated answers (P2.2); the client display never defines the score.

import { addCivilDays, getWeekday, type CivilDate } from "../game/riyadh-date";

export const BLITZ_RUN_DURATION_MS = 90_000;
/** The server still accepts a final answer up to 5 s after the window closes. */
export const BLITZ_CLOSE_GRACE_MS = 5_000;
/** PRD §5.16: maximum 12 runs per user per day, server-enforced. */
export const BLITZ_MAX_RUNS_PER_DAY = 12;

/** Every correct answer after the 3rd consecutive earns +1 bonus point. */
export const BLITZ_COMBO_BONUS_THRESHOLD = 3;

export type BlitzTier = 1 | 2 | 3;

/** PRD §5.16: points per question by tier (1/2/3). */
export const BLITZ_POINTS_BY_TIER: Readonly<Record<BlitzTier, number>> = {
  1: 2,
  2: 3,
  3: 5,
};

/**
 * Founder-approved tier ladder (2026-11-27): tier 2 from a 3 combo, tier 3
 * from a 6 combo. PRD §5.16 pins only the direction ("up on streaks, down
 * after a miss"); a miss resets the combo to 0, which lands the tier back at 1.
 */
export function getBlitzTierForCombo(combo: number): BlitzTier {
  assertNonNegativeInteger(combo, "Combo");
  if (combo >= 6) {
    return 3;
  }
  if (combo >= 3) {
    return 2;
  }
  return 1;
}

export interface BlitzRunState {
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly correct: number;
  readonly wrong: number;
}

export const EMPTY_BLITZ_RUN: BlitzRunState = {
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
};

function assertNonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function assertBlitzRunState(state: BlitzRunState): void {
  assertNonNegativeInteger(state.score, "Score");
  assertNonNegativeInteger(state.combo, "Combo");
  assertNonNegativeInteger(state.maxCombo, "Max combo");
  assertNonNegativeInteger(state.correct, "Correct count");
  assertNonNegativeInteger(state.wrong, "Wrong count");
  if (state.combo > state.maxCombo) {
    throw new RangeError("Combo cannot exceed the max combo.");
  }
}

function assertTier(tier: BlitzTier): void {
  if (tier !== 1 && tier !== 2 && tier !== 3) {
    throw new RangeError("Blitz tier must be 1, 2, or 3.");
  }
}

/**
 * Applies one server-validated answer to the run state. A correct answer
 * scores the tier's points, plus the +1 combo bonus from the 4th consecutive
 * correct answer onward; a wrong answer resets the combo to 0 and leaves the
 * score untouched. The input state is never mutated.
 */
export function applyBlitzAnswer(
  state: BlitzRunState,
  correct: boolean,
  tier: BlitzTier,
): BlitzRunState {
  assertBlitzRunState(state);
  assertTier(tier);

  if (!correct) {
    return { ...state, combo: 0, wrong: state.wrong + 1 };
  }

  const combo = state.combo + 1;
  const points =
    BLITZ_POINTS_BY_TIER[tier] + (combo > BLITZ_COMBO_BONUS_THRESHOLD ? 1 : 0);

  return {
    score: state.score + points,
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    correct: state.correct + 1,
    wrong: state.wrong,
  };
}

/**
 * PRD §5.11: the weekly window is Sunday 00:00 → Saturday 24:00 Asia/Riyadh,
 * so the week ends with the Fri–Sat weekend. Every day of the week resolves to
 * the Riyadh Sunday that starts its window; the reset is implicit via
 * week_start (no scheduled job) and past weeks remain queryable history.
 */
export function resolveBlitzWeekStart(date: CivilDate): CivilDate {
  return addCivilDays(date, -getWeekday(date));
}
