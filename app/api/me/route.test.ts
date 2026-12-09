import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

import { GET as me } from "@/app/api/me/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { meResponseSchema } from "@/lib/api/me";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function mockMeSummaryRpc(
  client: SupabaseClientMock,
  overrides: Record<string, unknown> = {},
): void {
  client.rpc.mockResolvedValue({
    data: {
      profile: { display_name: "عبدالله", timezone: "Asia/Riyadh" },
      stats: {
        total_xp: 1650,
        xp_today: 120,
        xp_day: "2026-11-27",
        current_streak: 4,
        best_streak: 9,
        streak_last_day: "2026-11-27",
        freezes_available: 1,
      },
      progress: [
        {
          game: "sudoku",
          best_level: 0,
          best_score: 0,
          best_length: 0,
          solves: 4,
          plays: 5,
          unlocked: { "6": true, "9": false },
        },
      ],
      achievements: [
        { key: "first_result", title: "أول نتيجة", description: "أول لعبة" },
        { key: "streak_3", title: "ثلاثة أيام", description: "سلسلة 3" },
      ],
      unlocked: [
        {
          achievement_key: "first_result",
          unlocked_at: "2026-11-25T10:00:00Z",
        },
      ],
      challenge_completed: true,
      ...overrides,
    },
    error: null,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/me", () => {
  it("answers guests with a typed 401 and never fabricates data", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await me();

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns the profile, rank, streak, progress, and challenge state", async () => {
    const client = useClient();
    mockMeSummaryRpc(client);

    const response = await me();

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("get_me_summary", {
      p_user: "user-1",
      p_today: "2026-11-27",
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const parsed = meResponseSchema.parse(await response.json());
    expect(parsed.recentDays).toHaveLength(90);
    expect(parsed.gameAverages).toEqual([]);
    expect(parsed).toMatchObject({
      profile: { displayName: "عبدالله", timezone: "Asia/Riyadh" },
      xp: { total: 1650, today: 120, day: "2026-11-27" },
      rank: {
        level: 4,
        name: "متنبّه",
        threshold: 1500,
        next: { level: 5, name: "فطِن", threshold: 2500 },
        xpToNext: 850,
      },
      streak: { current: 4, best: 9, lastDay: "2026-11-27", freezesAvailable: 1 },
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
        {
          key: "streak_3",
          title: "ثلاثة أيام",
          description: "سلسلة 3",
          unlockedAt: null,
        },
      ],
      // 2026-11-27 is a Friday: score ≥ 30 in one Speed Blitz run.
      dailyChallenge: {
        date: "2026-11-27",
        game: "speed_blitz",
        kind: "score",
        threshold: 30,
        choices: [
          { game: "speed_blitz", kind: "score", threshold: 30 },
          { game: "reverse_recall", kind: "best_length", threshold: 5 },
        ],
        status: "done",
      },
    });
  });

  it("describes a fresh account with honest zeroed values", async () => {
    const client = useClient();
    mockMeSummaryRpc(client, {
      profile: null,
      stats: null,
      progress: [],
      achievements: [],
      unlocked: [],
      challenge_completed: false,
    });

    const response = await me();

    expect(response.status).toBe(200);
    const body = meResponseSchema.parse(await response.json());
    expect(body.profile.displayName).toBeNull();
    expect(body.xp).toEqual({ total: 0, today: 0, day: null });
    expect(body.rank.level).toBe(1);
    expect(body.streak).toEqual({
      current: 0,
      best: 0,
      lastDay: null,
      freezesAvailable: 0,
    });
    expect(body.progress).toEqual([]);
    expect(body.achievements).toEqual([]);
    expect(body.dailyChallenge.status).toBe("pending");
  });

  it("maps database failures to the typed 500", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "database unavailable" },
    });

    const response = await me();

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });
});
