import { describe, expect, it, vi } from "vitest";

import { blitzStateResponseSchema } from "@/lib/api/speed-blitz";
import {
  BLITZ_STATE_FETCH_ERROR_CODES,
  BlitzStateFetchError,
  fetchBlitzState,
  getBlitzStateFetchMessage,
  isRetryableBlitzStateFetchErrorCode,
  type FetchBlitzStateOptions,
} from "./fetch-blitz-state";

const validStateResponse = blitzStateResponseSchema.parse({
  runsToday: 3,
  maxRunsPerDay: 12,
  remainingRunsToday: 9,
  weeklyBestScore: 44,
  personalBestScore: 68,
  plays: 11,
});

function createErrorBody(code: string, message: string): string {
  return JSON.stringify({ error: { code, message } });
}

async function captureFetchError(
  options: FetchBlitzStateOptions,
): Promise<BlitzStateFetchError> {
  try {
    await fetchBlitzState(options);
  } catch (error) {
    expect(error).toBeInstanceOf(BlitzStateFetchError);
    return error as BlitzStateFetchError;
  }

  throw new Error("fetchBlitzState was expected to throw a BlitzStateFetchError.");
}

describe("fetchBlitzState", () => {
  it("returns validated state on 200", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(validStateResponse), { status: 200 }),
      );

    await expect(fetchBlitzState({ fetchImplementation })).resolves.toStrictEqual(
      validStateResponse,
    );
    expect(fetchImplementation).toHaveBeenCalledWith("/api/games/speed-blitz/state");
  });

  it("maps network errors to retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureFetchError({ fetchImplementation });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableBlitzStateFetchErrorCode(error.code)).toBe(true);
  });

  it("maps 401 to non-retryable UNAUTHORIZED", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createErrorBody("UNAUTHORIZED", "تتطلب تسجيل الدخول."), {
        status: 401,
      }),
    );

    const error = await captureFetchError({ fetchImplementation });

    expect(error.code).toBe("UNAUTHORIZED");
    expect(isRetryableBlitzStateFetchErrorCode(error.code)).toBe(false);
  });

  it("rejects malformed 200 payloads as retryable INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ runsToday: 1 }), { status: 200 }),
      );

    const error = await captureFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
    expect(isRetryableBlitzStateFetchErrorCode(error.code)).toBe(true);
  });
});

describe("blitz state fetch messages", () => {
  it("provides non-empty Arabic copy for every error code", () => {
    for (const code of BLITZ_STATE_FETCH_ERROR_CODES) {
      expect(getBlitzStateFetchMessage(code).trim().length).toBeGreaterThan(0);
    }
  });
});
