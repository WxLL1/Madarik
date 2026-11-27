import { describe, expect, it } from "vitest";

import type { DailyFetchErrorCode } from "@/lib/daily/fetch-daily";
import { dailyPayloadSchema, type DailyPayload } from "@/lib/game/schemas";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import {
  resolveHomePuzzleCardState,
  shouldShowPuzzleCardError,
} from "./puzzle-card-state";

const PUZZLE_DATE = "2026-11-23";

const payload: DailyPayload = dailyPayloadSchema.parse({
  number: 7,
  payload: createTestPuzzle(),
});

function createRecord(overrides: Partial<MadarikDailyRecord> = {}): MadarikDailyRecord {
  return {
    status: "in_progress",
    guesses: [],
    mistakes: 0,
    timeMs: 0,
    ...overrides,
  };
}

describe("resolveHomePuzzleCardState", () => {
  it("stays on loading until the persisted store has hydrated", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: false,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ status: "won" }),
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("stays on loading while the Riyadh date is unresolved", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: null,
      dailyRecord: undefined,
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("shows a fresh day with the fetched number", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: 7,
      playStatus: "fresh",
      fetchError: null,
    });
  });

  it("omits the number while the request is pending", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "pending",
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "fresh",
      fetchError: null,
    });
  });

  it("reflects an in-progress attempt from the local record alone", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ mistakes: 1, guesses: [[1, 2, 3, 4]] }),
      fetchStatus: "pending",
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "in_progress",
      fetchError: null,
    });
  });

  it("reflects a won attempt even while the request is pending", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ status: "won", timeMs: 134_000 }),
      fetchStatus: "pending",
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "won",
      fetchError: null,
    });
  });

  it("reflects a lost attempt", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ status: "lost", mistakes: 4 }),
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: 7,
      playStatus: "lost",
      fetchError: null,
    });
  });

  it("keeps a finished attempt when the request fails afterwards", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ status: "won" }),
      fetchStatus: "error",
      fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "won",
      fetchError: "DAILY_PUZZLE_UNAVAILABLE",
    });
  });

  it("falls back to INTERNAL_ERROR when the error code is unknown", () => {
    const state = resolveHomePuzzleCardState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "error",
      fetchErrorCode: undefined,
    });

    expect(state).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "fresh",
      fetchError: "INTERNAL_ERROR",
    });
  });
});

describe("shouldShowPuzzleCardError", () => {
  const readyStates: Array<{
    readonly playStatus: "fresh" | "in_progress" | "won" | "lost";
    readonly fetchError: DailyFetchErrorCode | null;
  }> = [
    { playStatus: "fresh", fetchError: "NETWORK_ERROR" },
    { playStatus: "fresh", fetchError: "DAILY_PUZZLE_NOT_FOUND" },
    { playStatus: "fresh", fetchError: null },
    { playStatus: "in_progress", fetchError: "NETWORK_ERROR" },
    { playStatus: "won", fetchError: "DAILY_PUZZLE_UNAVAILABLE" },
    { playStatus: "lost", fetchError: "INTERNAL_ERROR" },
  ];

  it("surfaces the fetch error only for a fresh day", () => {
    const shown = readyStates.filter((state) =>
      shouldShowPuzzleCardError({
        kind: "ready",
        puzzleNumber: null,
        ...state,
      }),
    );

    expect(shown).toEqual([
      { playStatus: "fresh", fetchError: "NETWORK_ERROR" },
      { playStatus: "fresh", fetchError: "DAILY_PUZZLE_NOT_FOUND" },
    ]);
  });
});
