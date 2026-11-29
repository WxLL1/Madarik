// Streak rules (PRD §5.4): the streak is recomputed from the recorded result
// days on every submission — never incremented from client state — so it can
// never double-count a day and self-heals after a failed submission. The
// record_game_result SQL function (P2.2) mirrors this from game_results.

import { addCivilDays, type CivilDate } from "../game/riyadh-date";

export interface RecomputedStreak {
  /** Consecutive Riyadh days ending today or yesterday (0 when broken). */
  readonly current: number;
  /** The longest consecutive run over the full result history. */
  readonly best: number;
}

export interface StreakMilestone {
  readonly days: 3 | 7 | 14 | 30;
  readonly xp: number;
}

/** PRD §5.4: milestone bonuses, granted once each, in reach order. */
export const STREAK_MILESTONES: readonly StreakMilestone[] = [
  { days: 3, xp: 25 },
  { days: 7, xp: 50 },
  { days: 14, xp: 100 },
  { days: 30, xp: 200 },
];

function assertCivilDate(value: CivilDate): void {
  addCivilDays(value, 0);
}

function assertNonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

/**
 * Recomputes the streak from the distinct qualifying result days (any finished
 * game or session — wins and losses alike). The current streak counts the
 * consecutive run ending today; if today has no result yet, a run ending
 * yesterday still counts (it is alive, just at risk). Anything older is a
 * broken streak. The best streak is the longest run over the whole history,
 * so a break never erases it.
 */
export function recomputeStreakFromDays(
  resultDays: readonly CivilDate[],
  today: CivilDate,
): RecomputedStreak {
  assertCivilDate(today);

  const uniqueDays = [...new Set(resultDays)].sort();
  let best = 0;
  let run = 0;
  let previous: CivilDate | null = null;

  for (const day of uniqueDays) {
    assertCivilDate(day);
    if (day > today) {
      throw new RangeError("Result days cannot be in the future.");
    }
    run = previous !== null && day === addCivilDays(previous, 1) ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  const daySet = new Set(uniqueDays);
  const yesterday = addCivilDays(today, -1);
  let current = 0;
  if (daySet.has(today) || daySet.has(yesterday)) {
    let cursor = daySet.has(today) ? today : yesterday;
    current = 1;
    while (daySet.has(addCivilDays(cursor, -1))) {
      cursor = addCivilDays(cursor, -1);
      current += 1;
    }
  }

  return { current, best };
}

/**
 * Milestones reached by the current streak that are not granted yet. The
 * already-granted days come from user_milestones (P2.2); re-reaching a
 * threshold after a break never grants a second time.
 */
export function resolveNewStreakMilestones(
  currentStreak: number,
  grantedDays: readonly number[],
): readonly StreakMilestone[] {
  assertNonNegativeInteger(currentStreak, "Current streak");

  const granted = new Set<number>();
  for (const day of grantedDays) {
    assertNonNegativeInteger(day, "Granted milestone");
    if (!STREAK_MILESTONES.some((milestone) => milestone.days === day)) {
      throw new RangeError(`Unknown streak milestone: ${day}`);
    }
    granted.add(day);
  }

  return STREAK_MILESTONES.filter(
    (milestone) => currentStreak >= milestone.days && !granted.has(milestone.days),
  );
}
