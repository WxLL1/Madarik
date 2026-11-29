"use client";

import { create } from "zustand";

import type { DailyGameStatus } from "@/lib/game/daily-connections";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { MadarikDailyRecord } from "@/lib/store/schema";

export type DailyAttemptState = {
  readonly puzzleDate: CivilDate | null;
  readonly record: MadarikDailyRecord | null;
};

export interface DailyAttemptActions {
  /** Seeds the session attempt once; seeding over an existing same-day
   *  attempt is a no-op, which also makes StrictMode remounts safe. */
  readonly seedDailyAttempt: (
    puzzleDate: CivilDate,
    record: MadarikDailyRecord,
  ) => void;
  /** Appends exactly one new engine result to an in-progress attempt. A
   *  terminal record (won/lost) is immutable: it is stored with its final
   *  elapsed time and can never be replayed or extended. */
  readonly recordDailyGuess: (
    puzzleDate: CivilDate,
    record: MadarikDailyRecord,
  ) => void;
  /** Forgets the session attempt — sign-in/out hygiene so no session's
   *  attempt can ever surface into another account's or a guest's view. */
  readonly clearDailyAttempt: () => void;
}

export type DailyAttemptStore = DailyAttemptState & {
  readonly actions: DailyAttemptActions;
};

export function createInitialDailyAttemptState(): DailyAttemptState {
  return { puzzleDate: null, record: null };
}

function emptyRecord(): MadarikDailyRecord {
  return {
    status: "in_progress" as DailyGameStatus,
    guesses: [],
    mistakes: 0,
    timeMs: 0,
  };
}

/**
 * The session's daily attempt lives here — in memory only (PRD §5.1: guests'
 * attempts are never persisted, and a signed-in user's restore comes from the
 * server draft, never from localStorage). The module-level store survives SPA
 * navigation and React's double effect invocation, and dies on reload, which
 * is exactly the "in memory only" contract.
 */
export const useDailyAttemptStore = create<DailyAttemptStore>()((set, get) => ({
  ...createInitialDailyAttemptState(),
  actions: {
    seedDailyAttempt: (puzzleDate, record) => {
      const current = get();
      if (current.puzzleDate === puzzleDate && current.record !== null) {
        return;
      }

      set({ puzzleDate, record });
    },

    recordDailyGuess: (puzzleDate, record) => {
      const current = get();
      const existing = current.puzzleDate === puzzleDate ? current.record : null;

      if (
        existing === null ||
        existing.status !== "in_progress" ||
        record.guesses.length !== existing.guesses.length + 1
      ) {
        return;
      }

      set({ record });
    },

    clearDailyAttempt: () => {
      set(createInitialDailyAttemptState());
    },
  },
}));

export const emptyDailyRecord = emptyRecord;

/** Today's session attempt, or null when the store holds another day's. */
export function selectDailyAttempt(
  state: DailyAttemptState,
  puzzleDate: CivilDate | null,
): MadarikDailyRecord | null {
  if (puzzleDate === null || state.puzzleDate !== puzzleDate) {
    return null;
  }

  return state.record;
}
