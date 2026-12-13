import { describe, expect, it, vi } from "vitest";

import type { DailyErrorCode } from "@/lib/api/daily";
import {
  buildDailyStagePlan,
  dailyBundlePayloadSchema,
  type DailyBundlePayload,
} from "@/lib/game/daily-bundle";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import {
  DAILY_BUNDLE_API_URL,
  DailyFetchError,
  fetchDailyPuzzle,
  isRetryableDailyFetchErrorCode,
  type FetchDailyPuzzleOptions,
} from "./fetch-daily";

function makeBundlePayload(date = "2026-12-01"): DailyBundlePayload {
  const plan = buildDailyStagePlan(date);
  return dailyBundlePayloadSchema.parse({
    number: 9,
    date,
    stages: plan.map((slot) => {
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
            givens: Array.from({ length: 16 }, (_, idx) => (idx < 4 ? idx + 1 : 0)),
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
              [9, 0, 1, 2],
            ],
          };
      }
    }),
  });
}

const bundlePayload = makeBundlePayload();

function createErrorBody(code: DailyErrorCode, message: string): string {
  return JSON.stringify({ error: { code, message } });
}

async function captureDailyFetchError(
  options: FetchDailyPuzzleOptions,
): Promise<DailyFetchError> {
  try {
    await fetchDailyPuzzle(options);
  } catch (error) {
    expect(error).toBeInstanceOf(DailyFetchError);
    return error as DailyFetchError;
  }

  throw new Error("fetchDailyPuzzle was expected to throw a DailyFetchError.");
}

describe("fetchDailyPuzzle", () => {
  it("returns the validated 6-stage bundle and requests the versioned daily endpoint", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(bundlePayload), { status: 200 }));

    await expect(fetchDailyPuzzle({ fetchImplementation })).resolves.toStrictEqual(
      bundlePayload,
    );
    expect(fetchImplementation).toHaveBeenCalledWith(DAILY_BUNDLE_API_URL);
  });

  it("recovers from a stale cached payload by retrying once with cache reload", async () => {
    const legacyPayload = { number: 9, payload: createTestPuzzle() };
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(legacyPayload), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(bundlePayload), { status: 200 }),
      );

    await expect(fetchDailyPuzzle({ fetchImplementation })).resolves.toStrictEqual(
      bundlePayload,
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(1, DAILY_BUNDLE_API_URL);
    expect(fetchImplementation).toHaveBeenNthCalledWith(2, DAILY_BUNDLE_API_URL, {
      cache: "reload",
    });
  });

  it("throws INTERNAL_ERROR when the refreshed payload still fails schema validation", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ invalid: true }), { status: 200 }),
      );

    const error = await captureDailyFetchError({ fetchImplementation });
    expect(error.code).toBe("INTERNAL_ERROR");
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
  });

  it("maps a network failure to a retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureDailyFetchError({ fetchImplementation });
    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableDailyFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a 404 to a non-retryable DAILY_PUZZLE_NOT_FOUND", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createErrorBody("DAILY_PUZZLE_NOT_FOUND", "لغز اليوم غير متاح."), {
        status: 404,
      }),
    );

    const error = await captureDailyFetchError({ fetchImplementation });
    expect(error.code).toBe("DAILY_PUZZLE_NOT_FOUND");
    expect(isRetryableDailyFetchErrorCode(error.code)).toBe(false);
  });
});
