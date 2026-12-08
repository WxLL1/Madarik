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

export const MAX_STREAK_FREEZES = 2;
export const STREAK_FREEZE_EARN_INTERVAL = 7;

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

export interface StreakFreezeResolution {
  readonly freezeUsed: boolean;
  readonly gapDay: CivilDate | null;
  readonly nextFreezesAvailable: number;
  readonly nextFrozenDays: readonly CivilDate[];
}

/**
 * Checks whether a new gameplay submission bridges a single-day gap
 * (`prevLastDay + 2 === submissionDay`) using an available gameplay-earned
 * Streak Freeze (`E5.3`). Never bridges multi-day (`>= 2` missed days) gaps.
 */
export function resolveFreezeForSubmission(input: {
  readonly existingResultDays: readonly CivilDate[];
  readonly existingFrozenDays: readonly CivilDate[];
  readonly freezesAvailable: number;
  readonly submissionDay: CivilDate;
}): StreakFreezeResolution {
  assertCivilDate(input.submissionDay);
  const freezes = assertNonNegativeInteger(input.freezesAvailable, "Freezes available");
  if (freezes > MAX_STREAK_FREEZES) {
    throw new RangeError(`Freezes available cannot exceed ${MAX_STREAK_FREEZES}.`);
  }

  for (const d of input.existingFrozenDays) {
    assertCivilDate(d);
  }

  let prevLastDay: CivilDate | null = null;
  for (const d of input.existingResultDays) {
    assertCivilDate(d);
    if (d <= input.submissionDay && (prevLastDay === null || d > prevLastDay)) {
      prevLastDay = d;
    }
  }

  if (prevLastDay !== null && input.submissionDay === addCivilDays(prevLastDay, 2)) {
    const gapDay = addCivilDays(prevLastDay, 1);
    if (freezes > 0 && !input.existingFrozenDays.includes(gapDay)) {
      return {
        freezeUsed: true,
        gapDay,
        nextFreezesAvailable: freezes - 1,
        nextFrozenDays: [...input.existingFrozenDays, gapDay],
      };
    }
  }

  return {
    freezeUsed: false,
    gapDay: null,
    nextFreezesAvailable: freezes,
    nextFrozenDays: [...input.existingFrozenDays],
  };
}

/**
 * Recomputes current and best streak over played days plus frozen single-day
 * gap bridges (`E5.3`). Frozen days preserve continuity without incrementing
 * the streak count or milestone thresholds.
 */
export function recomputeStreakWithFreezes(input: {
  readonly resultDays: readonly CivilDate[];
  readonly frozenDays?: readonly CivilDate[];
  readonly today: CivilDate;
  readonly freezesAvailable?: number;
}): RecomputedStreak {
  assertCivilDate(input.today);
  const freezesAvailable = assertNonNegativeInteger(
    input.freezesAvailable ?? 0,
    "Freezes available",
  );
  if (freezesAvailable > MAX_STREAK_FREEZES) {
    throw new RangeError(`Freezes available cannot exceed ${MAX_STREAK_FREEZES}.`);
  }

  const playedSet = new Set<CivilDate>();
  for (const day of input.resultDays) {
    assertCivilDate(day);
    if (day > input.today) {
      throw new RangeError("Result days cannot be in the future.");
    }
    playedSet.add(day);
  }

  const frozenSet = new Set<CivilDate>();
  for (const day of input.frozenDays ?? []) {
    assertCivilDate(day);
    if (day > input.today) {
      throw new RangeError("Frozen days cannot be in the future.");
    }
    if (!playedSet.has(day)) {
      frozenSet.add(day);
    }
  }

  const timeline = [...new Set<CivilDate>([...playedSet, ...frozenSet])].sort();
  let best = 0;
  let run = 0;
  let previous: CivilDate | null = null;

  for (const day of timeline) {
    const isContiguous = previous !== null && day === addCivilDays(previous, 1);
    const inc = playedSet.has(day) ? 1 : 0;
    run = isContiguous ? run + inc : inc;
    best = Math.max(best, run);
    previous = day;
  }

  const timelineSet = new Set(timeline);
  const yesterday = addCivilDays(input.today, -1);
  const twoDaysAgo = addCivilDays(input.today, -2);
  let cursor: CivilDate | null = null;
  if (timelineSet.has(input.today)) {
    cursor = input.today;
  } else if (timelineSet.has(yesterday)) {
    cursor = yesterday;
  } else if (freezesAvailable > 0 && timelineSet.has(twoDaysAgo)) {
    cursor = twoDaysAgo;
  }

  let current = 0;
  if (cursor !== null) {
    while (timelineSet.has(cursor)) {
      if (playedSet.has(cursor)) {
        current += 1;
      }
      cursor = addCivilDays(cursor, -1);
    }
  }

  return { current, best };
}

/**
 * Grants +1 gameplay-earned Streak Freeze whenever the earned gameplay streak
 * crosses a multiple of 7 consecutive days, capped at 2 (`E5.3`).
 */
export function resolveNextFreezeBalance(input: {
  readonly previousEarnedStreak: number;
  readonly nextEarnedStreak: number;
  readonly currentFreezesAvailable: number;
}): number {
  const prev = assertNonNegativeInteger(input.previousEarnedStreak, "Previous streak");
  const next = assertNonNegativeInteger(input.nextEarnedStreak, "Next streak");
  const current = assertNonNegativeInteger(
    input.currentFreezesAvailable,
    "Current freezes available",
  );
  const cappedCurrent = Math.min(MAX_STREAK_FREEZES, current);

  if (
    next > prev &&
    Math.floor(next / STREAK_FREEZE_EARN_INTERVAL) >
      Math.floor(prev / STREAK_FREEZE_EARN_INTERVAL)
  ) {
    return Math.min(MAX_STREAK_FREEZES, cappedCurrent + 1);
  }
  return cappedCurrent;
}

/**
 * Whether a player's live streak needs a play before Riyadh midnight today to
 * avoid expiring or losing a freeze (`E5.3`).
 */
export function isStreakAtRisk(input: {
  readonly currentStreak: number;
  readonly lastDay: string | null | undefined;
  readonly today: CivilDate | null;
  readonly freezesAvailable?: number;
}): boolean {
  if (input.currentStreak <= 0 || !input.lastDay || input.today === null) {
    return false;
  }
  const yesterday = addCivilDays(input.today, -1);
  if (input.lastDay === yesterday) {
    return true;
  }
  const twoDaysAgo = addCivilDays(input.today, -2);
  return (input.freezesAvailable ?? 0) > 0 && input.lastDay === twoDaysAgo;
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
