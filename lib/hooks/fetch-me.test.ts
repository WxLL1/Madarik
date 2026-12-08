import { describe, expect, it, vi } from "vitest";

import { meResponseSchema } from "@/lib/api/me";
import {
  ME_FETCH_ERROR_CODES,
  MeFetchError,
  fetchMe,
  getMeFetchMessage,
  isRetryableMeFetchErrorCode,
  type FetchMeOptions,
} from "./fetch-me";

const meResponse = meResponseSchema.parse({
  profile: { displayName: "عبدالله", timezone: "Asia/Riyadh" },
  xp: { total: 1650, today: 120, day: "2026-11-27" },
  rank: {
    level: 4,
    name: "متنبّه",
    threshold: 1500,
    next: { level: 5, name: "فطِن", threshold: 2500 },
    xpToNext: 850,
  },
  streak: { current: 4, best: 9, lastDay: "2026-11-27", freezesAvailable: 0 },
  progress: [
    {
      game: "sudoku",
      bestLevel: 0,
      bestScore: 0,
      bestLength: 0,
      solves: 4,
      plays: 5,
      unlocked: { "6": true, "9": false },
    },
  ],
  achievements: [
    {
      key: "first_result",
      title: "أول نتيجة",
      description: "أول لعبة",
      unlockedAt: "2026-11-25T10:00:00Z",
    },
  ],
  dailyChallenge: {
    date: "2026-11-27",
    game: "sudoku",
    kind: "any_solve",
    threshold: null,
    choices: [
      { game: "sudoku", kind: "any_solve", threshold: null },
      { game: "word_connections", kind: "any_solve", threshold: null },
    ],
    status: "pending",
  },
});

function createErrorBody(code: string, message: string): string {
  return JSON.stringify({ error: { code, message } });
}

async function captureMeFetchError(options: FetchMeOptions): Promise<MeFetchError> {
  try {
    await fetchMe(options);
  } catch (error) {
    expect(error).toBeInstanceOf(MeFetchError);
    return error as MeFetchError;
  }

  throw new Error("fetchMe was expected to throw a MeFetchError.");
}

describe("fetchMe", () => {
  it("returns the validated payload and requests the me route", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(meResponse), { status: 200 }));

    await expect(fetchMe({ fetchImplementation })).resolves.toStrictEqual(meResponse);
    expect(fetchImplementation).toHaveBeenCalledWith("/api/me");
  });

  it("honors an injected request URL", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(meResponse), { status: 200 }));

    await fetchMe({
      requestUrl: "/api/me?preview=1",
      fetchImplementation,
    });

    expect(fetchImplementation).toHaveBeenCalledWith("/api/me?preview=1");
  });

  it("maps a network failure to a retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureMeFetchError({ fetchImplementation });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableMeFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a 401 to a non-retryable UNAUTHORIZED (an honest guest state)", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          createErrorBody("UNAUTHORIZED", "هذه العملية تتطلب تسجيل الدخول."),
          { status: 401 },
        ),
      );

    const error = await captureMeFetchError({ fetchImplementation });

    expect(error.code).toBe("UNAUTHORIZED");
    expect(isRetryableMeFetchErrorCode(error.code)).toBe(false);
  });

  it("maps an unparseable error body to a retryable INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "gone" }), { status: 500 }),
      );

    const error = await captureMeFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
    expect(isRetryableMeFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a non-JSON success body to INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("<html>", { status: 200 }));

    const error = await captureMeFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects an invalid success payload as INTERNAL_ERROR", async () => {
    const invalidPayload = {
      ...meResponse,
      xp: { ...meResponse.xp, total: -1 },
    };
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(invalidPayload), { status: 200 }));

    const error = await captureMeFetchError({ fetchImplementation });

    expect(error.code).toBe("INTERNAL_ERROR");
  });
});

describe("me fetch error copy", () => {
  it("covers every code with non-empty Arabic guidance", () => {
    for (const code of ME_FETCH_ERROR_CODES) {
      expect(getMeFetchMessage(code).trim().length).toBeGreaterThan(0);
    }
  });

  it("never suggests retrying an unauthorized request", () => {
    expect(isRetryableMeFetchErrorCode("UNAUTHORIZED")).toBe(false);
    expect(ME_FETCH_ERROR_CODES.filter(isRetryableMeFetchErrorCode)).toEqual([
      "NETWORK_ERROR",
      "INTERNAL_ERROR",
    ]);
  });
});
