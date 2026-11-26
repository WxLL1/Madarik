import { describe, expect, it } from "vitest";

import { dailyPayloadSchema, type DailyPayload } from "@/lib/game/schemas";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import { resolveDailyPageState } from "./page-state";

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

describe("resolveDailyPageState", () => {
  it("stays on loading until the persisted store has hydrated", () => {
    const state = resolveDailyPageState({
      hydrationReady: false,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({ status: "won", mistakes: 2 }),
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("stays on loading while the Riyadh date is unresolved", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: null,
      dailyRecord: createRecord({ status: "won" }),
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("keeps a finished local attempt even while the request is pending", () => {
    const record = createRecord({ status: "won" });
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: record,
      fetchStatus: "pending",
    });

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("attaches the fetched payload to an already-played day", () => {
    const record = createRecord({ status: "lost", mistakes: 4 });
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: record,
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload,
    });
  });

  it("keeps a finished attempt when the request fails afterwards", () => {
    const record = createRecord({ status: "won", mistakes: 1 });
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: record,
      fetchStatus: "error",
      fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
    });

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("keeps a finished attempt even when today's puzzle is missing", () => {
    const record = createRecord({ status: "won" });
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: record,
      fetchStatus: "error",
      fetchErrorCode: "DAILY_PUZZLE_NOT_FOUND",
    });

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("treats an in-progress record as still loading while pending", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord(),
      fetchStatus: "pending",
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("returns a playable state carrying the date and the in-progress record", () => {
    const record = createRecord({ mistakes: 2, guesses: [[1, 1, 1, 2]] });
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: record,
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record,
    });
  });

  it("returns a plain playable state without any record", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "success",
      payload,
    });

    expect(state).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record: null,
    });
  });

  it("renders empty when today has no published puzzle", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "error",
      fetchErrorCode: "DAILY_PUZZLE_NOT_FOUND",
    });

    expect(state).toEqual({ kind: "empty" });
  });

  it("renders an error for retryable failures", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "error",
      fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
    });

    expect(state).toEqual({ kind: "error", code: "DAILY_PUZZLE_UNAVAILABLE" });
  });

  it("falls back to INTERNAL_ERROR when the error code is unknown", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "error",
      fetchErrorCode: undefined,
    });

    expect(state).toEqual({ kind: "error", code: "INTERNAL_ERROR" });
  });

  it("guards against a successful status without a payload", () => {
    const state = resolveDailyPageState({
      hydrationReady: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "success",
      payload: undefined,
    });

    expect(state).toEqual({ kind: "error", code: "INTERNAL_ERROR" });
  });
});
