import { describe, expect, it } from "vitest";

import {
  buildDailyStagePlan,
  dailyBundlePayloadSchema,
  type DailyBundlePayload,
} from "@/lib/game/daily-bundle";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import { getDailyFetchMessage } from "./fetch-daily";
import { getDailyStateFetchMessage } from "./fetch-daily-state";
import type { DailyRecord } from "./daily-record";
import {
  dailyStateDraftToRecord,
  dailyStateResultToRecord,
  resolveDailyPageState,
  type DailyPageInput,
} from "./page-state";

const PUZZLE_DATE = "2026-12-01";
const PLAN = buildDailyStagePlan(PUZZLE_DATE);

const payload: DailyBundlePayload = dailyBundlePayloadSchema.parse({
  number: 9,
  date: PUZZLE_DATE,
  stages: PLAN.map((slot) => {
    switch (slot.game) {
      case "word_connections":
        return {
          stageIndex: slot.stageIndex,
          game: "word_connections",
          difficulty: slot.difficulty,
          maxMistakes: 4,
          puzzle: createTestPuzzle(),
        };
      case "matrix":
        return {
          stageIndex: slot.stageIndex,
          game: "matrix",
          difficulty: slot.difficulty,
          gridSize: 3,
          litCount: 4,
          maxAttempts: 3,
          patterns: [
            [0, 1, 2, 3],
            [1, 2, 3, 4],
            [2, 3, 4, 5],
          ],
        };
      case "sudoku":
        return {
          stageIndex: slot.stageIndex,
          game: "sudoku",
          difficulty: slot.difficulty,
          size: 4,
          sudokuDifficulty: 1,
          givens: Array.from({ length: 16 }, () => 0),
        };
      case "logic_grid":
        return {
          stageIndex: slot.stageIndex,
          game: "logic_grid",
          difficulty: slot.difficulty,
          puzzleId: 10,
          size: 3,
          title: "لغز",
          payload: {
            title: "لغز",
            categories: [
              { label: "أ", items: ["1", "2", "3"] },
              { label: "ب", items: ["س", "ص", "ع"] },
              { label: "ج", items: ["ق", "ك", "ل"] },
            ],
            clues: [],
          },
        };
      case "n_back":
        return {
          stageIndex: slot.stageIndex,
          game: "n_back",
          difficulty: slot.difficulty,
          level: 2,
          stepCount: 12,
          targetCount: 3,
          passAccuracy: 70,
          sequence: Array.from({ length: 12 }, () => "أ"),
        };
      case "reverse_recall":
        return {
          stageIndex: slot.stageIndex,
          game: "reverse_recall",
          difficulty: slot.difficulty,
          length: 4,
          maxAttempts: 3,
          sequences: [
            [1, 2, 3, 4],
            [5, 6, 7, 8],
          ],
        };
    }
  }),
});

const completedStages = PLAN.map((slot) => ({
  stageIndex: slot.stageIndex,
  game: slot.game,
  difficulty: slot.difficulty,
  passed: true,
  mistakes: 0,
  timeMs: 12_000,
}));

function createRecord(overrides: Partial<DailyRecord> = {}): DailyRecord {
  return {
    status: "in_progress",
    currentStageIndex: 0,
    completedStages: [],
    totalMistakes: 0,
    timeMs: 0,
    ...overrides,
  };
}

function createInput(overrides: Partial<DailyPageInput> = {}): DailyPageInput {
  return {
    puzzleDate: PUZZLE_DATE,
    authPending: false,
    signedIn: false,
    serverStateStatus: "success",
    serverStateErrorCode: null,
    serverState: null,
    memoryRecord: undefined,
    fetchStatus: "success",
    payload,
    ...overrides,
  };
}

describe("resolveDailyPageState", () => {
  it("stays on loading while Riyadh date or auth session is unresolved", () => {
    expect(resolveDailyPageState(createInput({ puzzleDate: null }))).toEqual({
      kind: "loading",
    });
    expect(resolveDailyPageState(createInput({ authPending: true }))).toEqual({
      kind: "loading",
    });
  });

  it("maps guest completed run immediately without waiting on bundle", () => {
    const record = createRecord({ status: "won", completedStages, timeMs: 72_000 });
    expect(
      resolveDailyPageState(
        createInput({ memoryRecord: record, fetchStatus: "pending" }),
      ),
    ).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("maps signed-in server result and draft accurately", () => {
    const resultRecord = dailyStateResultToRecord({
      outcome: "win",
      stagesPassed: 6,
      totalMistakes: 0,
      elapsedMs: 72_000,
      stages: completedStages,
    });
    expect(resultRecord.status).toBe("won");
    expect(resultRecord.completedStages).toHaveLength(6);

    const draftRecord = dailyStateDraftToRecord({
      currentStageIndex: 2,
      completedStages: completedStages.slice(0, 2),
    });
    expect(draftRecord).toEqual({
      status: "in_progress",
      currentStageIndex: 2,
      completedStages: completedStages.slice(0, 2),
      totalMistakes: 0,
      timeMs: 24_000,
    });

    expect(
      resolveDailyPageState(
        createInput({
          signedIn: true,
          serverStateStatus: "error",
          serverStateErrorCode: "NETWORK_ERROR",
        }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyStateFetchMessage("NETWORK_ERROR"),
    });

    expect(
      resolveDailyPageState(
        createInput({
          fetchStatus: "error",
          fetchErrorCode: "DAILY_PUZZLE_NOT_FOUND",
        }),
      ),
    ).toEqual({ kind: "empty" });

    expect(
      resolveDailyPageState(
        createInput({
          fetchStatus: "error",
          fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
        }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyFetchMessage("DAILY_PUZZLE_UNAVAILABLE"),
    });
  });
});
