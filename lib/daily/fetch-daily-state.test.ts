import { describe, expect, it, vi } from "vitest";

import { dailyStateResponseSchema } from "@/lib/api/daily-state";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import {
  DAILY_STATE_FETCH_ERROR_CODES,
  DailyStateFetchError,
  fetchDailyState,
  getDailyStateFetchMessage,
  isRetryableDailyStateFetchErrorCode,
  type FetchDailyStateOptions,
} from "./fetch-daily-state";

const stateResponse = dailyStateResponseSchema.parse({
  day: "2026-11-29",
  result: {
    outcome: "win",
    stagesPassed: 6,
    totalMistakes: 1,
    elapsedMs: 65_000,
    stages: buildDailyStagePlan("2026-11-29").map((slot, index) => ({
      stageIndex: slot.stageIndex,
      game: slot.game,
      difficulty: slot.difficulty,
      passed: true,
      mistakes: index === 0 ? 1 : 0,
      timeMs: 10_000,
    })),
  },
  draft: null,
});

function createErrorBody(code: string, message: string): string {
  return JSON.stringify({ error: { code, message } });
}

async function captureDailyStateFetchError(
  options: FetchDailyStateOptions,
): Promise<DailyStateFetchError> {
  try {
    await fetchDailyState(options);
  } catch (error) {
    expect(error).toBeInstanceOf(DailyStateFetchError);
    return error as DailyStateFetchError;
  }

  throw new Error("fetchDailyState was expected to throw a DailyStateFetchError.");
}

describe("fetchDailyState", () => {
  it("returns the validated payload and requests the state route", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(stateResponse), { status: 200 }));

    await expect(fetchDailyState({ fetchImplementation })).resolves.toStrictEqual(
      stateResponse,
    );
    expect(fetchImplementation).toHaveBeenCalledWith("/api/games/daily/state");
  });

  it("maps a network failure to a retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableDailyStateFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a 401 to a non-retryable UNAUTHORIZED (an honest guest state)", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createErrorBody("UNAUTHORIZED", "هذه العملية تتطلب تسجيل الدخول."), {
        status: 401,
      }),
    );

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("UNAUTHORIZED");
    expect(isRetryableDailyStateFetchErrorCode(error.code)).toBe(false);
  });

  it("maps rate limiting to a retryable RATE_LIMITED", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createErrorBody("RATE_LIMITED", "محاولات كثيرة جدًا."), {
        status: 429,
      }),
    );

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("RATE_LIMITED");
    expect(isRetryableDailyStateFetchErrorCode(error.code)).toBe(true);
  });

  it("degrades an unknown error code to a retryable INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(createErrorBody("MYSTERY_CODE", "غير معروف"), { status: 400 }),
      );

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
    expect(isRetryableDailyStateFetchErrorCode(error.code)).toBe(true);
  });

  it("maps an unparseable error body to a retryable INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "gone" }), { status: 500 }),
      );

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });

  it("maps a non-JSON success body to INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("<html>", { status: 200 }));

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects an invalid success payload as INTERNAL_ERROR", async () => {
    const invalidPayload = { ...stateResponse, day: "not-a-date" };
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(invalidPayload), { status: 200 }));

    const error = await captureDailyStateFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });
});

describe("daily state fetch error copy", () => {
  it("covers every code with non-empty Arabic guidance", () => {
    for (const code of DAILY_STATE_FETCH_ERROR_CODES) {
      expect(getDailyStateFetchMessage(code).trim().length).toBeGreaterThan(0);
    }
  });

  it("never suggests retrying an unauthorized request", () => {
    expect(isRetryableDailyStateFetchErrorCode("UNAUTHORIZED")).toBe(false);
    expect(
      DAILY_STATE_FETCH_ERROR_CODES.filter(isRetryableDailyStateFetchErrorCode),
    ).toEqual(["NETWORK_ERROR", "RATE_LIMITED", "INTERNAL_ERROR"]);
  });
});
