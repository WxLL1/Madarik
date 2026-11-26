import { describe, expect, it, vi } from "vitest";

import type { DailyErrorCode } from "@/lib/api/daily";
import { dailyPayloadSchema, type DailyPayload } from "@/lib/game/schemas";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import {
  DAILY_FETCH_ERROR_CODES,
  DailyFetchError,
  fetchDailyPuzzle,
  getDailyFetchMessage,
  isRetryableDailyFetchErrorCode,
  type FetchDailyPuzzleOptions,
} from "./fetch-daily";

const dailyPayload: DailyPayload = dailyPayloadSchema.parse({
  number: 42,
  payload: createTestPuzzle(),
});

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
  it("returns the validated payload and requests the daily route", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(dailyPayload), { status: 200 }));

    await expect(fetchDailyPuzzle({ fetchImplementation })).resolves.toStrictEqual(
      dailyPayload,
    );
    expect(fetchImplementation).toHaveBeenCalledWith("/api/daily");
  });

  it("honors an injected request URL", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(dailyPayload), { status: 200 }));

    await fetchDailyPuzzle({
      requestUrl: "/api/daily?preview=1",
      fetchImplementation,
    });

    expect(fetchImplementation).toHaveBeenCalledWith("/api/daily?preview=1");
  });

  it("maps a network failure to a retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureDailyFetchError({ fetchImplementation });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableDailyFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a non-JSON body to INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("<html>", { status: 200 }));

    const error = await captureDailyFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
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

  it("maps a 502 to a retryable DAILY_PUZZLE_UNAVAILABLE", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          createErrorBody("DAILY_PUZZLE_UNAVAILABLE", "تعذر تحميل لغز اليوم."),
          { status: 502 },
        ),
      );

    const error = await captureDailyFetchError({ fetchImplementation });

    expect(error.code).toBe("DAILY_PUZZLE_UNAVAILABLE");
    expect(isRetryableDailyFetchErrorCode(error.code)).toBe(true);
  });

  it("maps an unparseable error body to INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "gone" }), { status: 500 }),
      );

    const error = await captureDailyFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects an invalid success payload as INTERNAL_ERROR", async () => {
    const invalidPayload = {
      ...dailyPayload,
      payload: { ...dailyPayload.payload, groups: [] },
    };
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(invalidPayload), { status: 200 }));

    const error = await captureDailyFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });
});

describe("daily fetch error copy", () => {
  it("covers every code with non-empty Arabic guidance", () => {
    for (const code of DAILY_FETCH_ERROR_CODES) {
      expect(getDailyFetchMessage(code).trim().length).toBeGreaterThan(0);
    }
  });

  it("never suggests retrying a missing daily puzzle", () => {
    expect(isRetryableDailyFetchErrorCode("DAILY_PUZZLE_NOT_FOUND")).toBe(false);
    expect(DAILY_FETCH_ERROR_CODES.filter(isRetryableDailyFetchErrorCode)).toEqual([
      "NETWORK_ERROR",
      "DAILY_PUZZLE_UNAVAILABLE",
      "INTERNAL_ERROR",
    ]);
  });
});
