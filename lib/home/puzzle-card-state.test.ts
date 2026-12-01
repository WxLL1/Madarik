import { describe, expect, it } from "vitest";

import type { DailyRecord } from "@/lib/daily/daily-record";
import {
  buildDailyStagePlan,
  dailyBundlePayloadSchema,
  type DailyBundlePayload,
} from "@/lib/game/daily-bundle";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import {
  resolveHomePuzzleCardState,
  shouldShowPuzzleCardError,
} from "./puzzle-card-state";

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

describe("resolveHomePuzzleCardState", () => {
  it("stays on loading until ready and puzzleDate resolve", () => {
    expect(
      resolveHomePuzzleCardState({
        ready: false,
        puzzleDate: PUZZLE_DATE,
        dailyRecord: undefined,
        fetchStatus: "success",
        payload,
      }),
    ).toEqual({ kind: "loading" });
  });

  it("shows fresh, in_progress stage count, and finished stagesPassed", () => {
    const fresh = resolveHomePuzzleCardState({
      ready: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: undefined,
      fetchStatus: "success",
      payload,
    });
    expect(fresh).toEqual({
      kind: "ready",
      puzzleNumber: 9,
      playStatus: "fresh",
      currentStageNumber: 1,
      stagesPassed: 0,
      fetchError: null,
    });

    const completedTwo = PLAN.slice(0, 2).map((slot, index) => ({
      stageIndex: slot.stageIndex,
      game: slot.game,
      difficulty: slot.difficulty,
      passed: index === 0,
      mistakes: 0,
      timeMs: 10_000,
    }));
    const inProgress = resolveHomePuzzleCardState({
      ready: true,
      puzzleDate: PUZZLE_DATE,
      dailyRecord: createRecord({
        currentStageIndex: 2,
        completedStages: completedTwo,
      }),
      fetchStatus: "pending",
    });
    expect(inProgress).toEqual({
      kind: "ready",
      puzzleNumber: null,
      playStatus: "in_progress",
      currentStageNumber: 3,
      stagesPassed: 1,
      fetchError: null,
    });

    if (fresh.kind === "ready") {
      expect(shouldShowPuzzleCardError(fresh)).toBe(false);
    }
  });
});
