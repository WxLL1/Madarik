import { describe, expect, it, vi } from "vitest";

import {
  leaderboardMeResponseSchema,
  leaderboardResponseSchema,
} from "@/lib/api/leaderboards";
import {
  LEADERBOARD_FETCH_ERROR_CODES,
  LeaderboardFetchError,
  fetchLeaderboard,
  fetchLeaderboardMe,
  getLeaderboardFetchMessage,
  isRetryableLeaderboardFetchErrorCode,
  type FetchLeaderboardOptions,
} from "./fetch-leaderboard";

const leaderboardResponse = leaderboardResponseSchema.parse({
  game: "speed_blitz",
  category: null,
  rows: [
    { displayName: "لاعب", value: 120, achievedAt: "2026-11-24T10:00:00Z" },
    { displayName: "منافس", value: 90, achievedAt: "2026-11-23T10:00:00Z" },
  ],
});

function createErrorBody(code: string, message: string): string {
  return JSON.stringify({ error: { code, message } });
}

async function captureLeaderboardFetchError(
  game: Parameters<typeof fetchLeaderboard>[0],
  category: string | null,
  options: FetchLeaderboardOptions,
): Promise<LeaderboardFetchError> {
  try {
    await fetchLeaderboard(game, category, options);
  } catch (error) {
    expect(error).toBeInstanceOf(LeaderboardFetchError);
    return error as LeaderboardFetchError;
  }

  throw new Error("fetchLeaderboard was expected to throw a LeaderboardFetchError.");
}

describe("fetchLeaderboard", () => {
  it("returns the validated board and requests the route by game", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(leaderboardResponse), { status: 200 }),
      );

    await expect(
      fetchLeaderboard("speed_blitz", null, { fetchImplementation }),
    ).resolves.toStrictEqual(leaderboardResponse);
    expect(fetchImplementation).toHaveBeenCalledWith(
      "/api/leaderboards?game=speed_blitz",
    );
  });

  it("queries the cumulative xp leaderboard cleanly", async () => {
    const xpResponse = leaderboardResponseSchema.parse({
      game: "xp",
      category: null,
      rows: [{ displayName: "بطل", value: 1450, achievedAt: "2026-12-01T10:00:00Z" }],
    });
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(xpResponse), { status: 200 }));

    await expect(
      fetchLeaderboard("xp", null, { fetchImplementation }),
    ).resolves.toStrictEqual(xpResponse);

    expect(fetchImplementation).toHaveBeenCalledWith("/api/leaderboards?game=xp");
  });

  it("maps a network failure to a retryable NETWORK_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureLeaderboardFetchError("xp", null, {
      fetchImplementation,
    });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(isRetryableLeaderboardFetchErrorCode(error.code)).toBe(true);
  });

  it("maps a 400 to a non-retryable INVALID_PAYLOAD", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createErrorBody("INVALID_PAYLOAD", "لوحة غير معروفة."), {
        status: 400,
      }),
    );

    const error = await captureLeaderboardFetchError(
      // A stale client could still name a game the server does not know; the
      // cast documents that the runtime defense exists below the type system.
      "chess" as Parameters<typeof fetchLeaderboard>[0],
      null,
      { fetchImplementation },
    );

    expect(error.code).toBe("INVALID_PAYLOAD");
    expect(isRetryableLeaderboardFetchErrorCode(error.code)).toBe(false);
  });

  it("maps an unparseable error body to a retryable INTERNAL_ERROR", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "gone" }), { status: 500 }),
      );

    const error = await captureLeaderboardFetchError("speed_blitz", null, {
      fetchImplementation,
    });

    expect(error.code).toBe("INTERNAL_ERROR");
    expect(isRetryableLeaderboardFetchErrorCode(error.code)).toBe(true);
  });

  it("rejects an invalid success payload as INTERNAL_ERROR", async () => {
    const invalidPayload = { ...leaderboardResponse, rows: "not-an-array" };
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(invalidPayload), { status: 200 }));

    const error = await captureLeaderboardFetchError("speed_blitz", null, {
      fetchImplementation,
    });

    expect(error.code).toBe("INTERNAL_ERROR");
  });

  it("queries weekly_xp and personalized /me ranks cleanly", async () => {
    const weeklyPayload = leaderboardResponseSchema.parse({
      game: "weekly_xp",
      category: null,
      rows: [{ displayName: "سالم", value: 320, achievedAt: "2026-12-08T08:00:00Z" }],
    });
    const mePayload = leaderboardMeResponseSchema.parse({
      boards: {
        speed_blitz: {
          isInTop20: true,
          selfRowIndex: 0,
          selfRank: 1,
          totalPlayers: 12,
          gapToTop20: null,
          selfValue: 120,
        },
        weekly_xp: {
          isInTop20: false,
          selfRowIndex: null,
          selfRank: 23,
          totalPlayers: 40,
          gapToTop20: 15,
          selfValue: 205,
        },
        xp: {
          isInTop20: false,
          selfRowIndex: null,
          selfRank: null,
          totalPlayers: 40,
          gapToTop20: null,
          selfValue: null,
        },
      },
    });
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(weeklyPayload), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(mePayload), { status: 200 }));

    await expect(
      fetchLeaderboard("weekly_xp", null, { fetchImplementation }),
    ).resolves.toStrictEqual(weeklyPayload);
    await expect(fetchLeaderboardMe({ fetchImplementation })).resolves.toStrictEqual(
      mePayload,
    );

    expect(fetchImplementation).toHaveBeenNthCalledWith(
      1,
      "/api/leaderboards?game=weekly_xp",
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(2, "/api/leaderboards/me");
  });
});

describe("leaderboard fetch error copy", () => {
  it("covers every code with non-empty Arabic guidance", () => {
    for (const code of LEADERBOARD_FETCH_ERROR_CODES) {
      expect(getLeaderboardFetchMessage(code).trim().length).toBeGreaterThan(0);
    }
  });

  it("never suggests retrying an unknown board", () => {
    expect(isRetryableLeaderboardFetchErrorCode("INVALID_PAYLOAD")).toBe(false);
    expect(
      LEADERBOARD_FETCH_ERROR_CODES.filter(isRetryableLeaderboardFetchErrorCode),
    ).toEqual(["NETWORK_ERROR", "INTERNAL_ERROR"]);
  });
});
