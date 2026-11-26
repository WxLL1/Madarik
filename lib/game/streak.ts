import { addCivilDays, type CivilDate } from "./riyadh-date";

export interface StreakState {
  current: number;
  best: number;
  lastDate: CivilDate | null;
}

function assertCounter(value: number, name: "current" | "best"): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Streak ${name} must be a non-negative safe integer.`);
  }
}

function assertValidState(state: Readonly<StreakState>): void {
  assertCounter(state.current, "current");
  assertCounter(state.best, "best");
  if (state.best < state.current) {
    throw new RangeError("Best streak cannot be smaller than the current streak.");
  }
  if (state.lastDate !== null) {
    addCivilDays(state.lastDate, 0);
  }
}

/**
 * Commits a finished daily puzzle using its Asia/Riyadh civil date. Completion
 * outcome is intentionally irrelevant: both wins and losses extend the streak.
 * Same-day commits return the original state, making replays idempotent.
 */
export function updateStreak(
  state: Readonly<StreakState>,
  today: CivilDate,
): StreakState {
  addCivilDays(today, 0);
  assertValidState(state);

  if (state.lastDate === today) {
    return state;
  }

  const current = state.lastDate === addCivilDays(today, -1) ? state.current + 1 : 1;
  assertCounter(current, "current");

  return {
    current,
    best: Math.max(state.best, current),
    lastDate: today,
  };
}
