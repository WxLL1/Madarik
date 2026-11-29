import { beforeEach, describe, expect, it } from "vitest";

import type { Difficulty } from "@/lib/game/schemas";
import {
  createInitialDailyAttemptState,
  emptyDailyRecord,
  selectDailyAttempt,
  useDailyAttemptStore,
} from "./daily-attempt-store";

const DATE = "2026-11-23";
const OTHER_DATE = "2026-11-24";

function record(overrides: Partial<ReturnType<typeof emptyDailyRecord>> = {}) {
  return { ...emptyDailyRecord(), ...overrides };
}

describe("daily attempt store (in-memory session attempt)", () => {
  beforeEach(() => {
    // One module-level store backs the whole session; every test starts from
    // the empty state the app boots with.
    useDailyAttemptStore.setState(createInitialDailyAttemptState());
  });
  it("seeds the attempt once and ignores same-day reseeding", () => {
    const store = useDailyAttemptStore;

    store.getState().actions.seedDailyAttempt(DATE, record());
    store
      .getState()
      .actions.seedDailyAttempt(DATE, record({ mistakes: 3, guesses: [[2, 2, 2, 2]] }));

    expect(selectDailyAttempt(store.getState(), DATE)).toEqual(record());
  });

  it("resets to the initial empty state", () => {
    expect(createInitialDailyAttemptState()).toEqual({
      puzzleDate: null,
      record: null,
    });
    expect(selectDailyAttempt(createInitialDailyAttemptState(), DATE)).toBeNull();
  });

  it("appends exactly one new engine result per call", () => {
    const store = useDailyAttemptStore;
    store.getState().actions.seedDailyAttempt(DATE, record());

    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ mistakes: 1, guesses: [[1, 1, 1, 2]] }));
    // A stale submission (no new row) is ignored.
    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ mistakes: 1, guesses: [[1, 1, 1, 2]] }));

    expect(selectDailyAttempt(store.getState(), DATE)).toEqual(
      record({ mistakes: 1, guesses: [[1, 1, 1, 2]] }),
    );
  });

  it("ignores submissions for another day or an unseeded store", () => {
    const store = useDailyAttemptStore;

    store
      .getState()
      .actions.recordDailyGuess(OTHER_DATE, record({ guesses: [[1, 1, 1, 1]] }));
    expect(store.getState().record).toBeNull();

    store.getState().actions.seedDailyAttempt(DATE, record());
    store
      .getState()
      .actions.recordDailyGuess(OTHER_DATE, record({ guesses: [[1, 1, 1, 1]] }));
    expect(selectDailyAttempt(store.getState(), DATE)).toEqual(record());
    expect(selectDailyAttempt(store.getState(), OTHER_DATE)).toBeNull();
  });

  it("locks the attempt once it reaches a terminal status", () => {
    const store = useDailyAttemptStore;
    store.getState().actions.seedDailyAttempt(DATE, record());

    const guesses: Difficulty[][] = [
      [1, 1, 1, 1],
      [2, 2, 2, 2],
      [3, 3, 3, 3],
      [4, 4, 4, 4],
    ];
    // One row per submit, exactly like the board's engine flow.
    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ guesses: guesses.slice(0, 1) }));
    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ guesses: guesses.slice(0, 2) }));
    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ guesses: guesses.slice(0, 3) }));

    const won = record({
      status: "won",
      timeMs: 65_000,
      guesses,
    });
    store.getState().actions.recordDailyGuess(DATE, won);

    // A terminal record is immutable: no further guess can extend it.
    store
      .getState()
      .actions.recordDailyGuess(DATE, record({ status: "lost", mistakes: 4 }));

    expect(selectDailyAttempt(store.getState(), DATE)).toEqual(won);
  });

  it("clears the session attempt for sign-in/out hygiene", () => {
    const store = useDailyAttemptStore;
    store.getState().actions.seedDailyAttempt(DATE, record({ mistakes: 1 }));

    store.getState().actions.clearDailyAttempt();

    expect(store.getState().puzzleDate).toBeNull();
    expect(store.getState().record).toBeNull();
  });
});
