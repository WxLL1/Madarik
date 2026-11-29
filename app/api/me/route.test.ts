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
  type QueryResult,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

/** Enqueues the six reads of GET /api/me in the route's Promise.all order. */
function enqueueMeQueries(
  client: SupabaseClientMock,
  overrides: Partial<Record<string, QueryResult>> = {},
): void {
  const resolve = (table: string, data: unknown): QueryResult => ({
    data,
    error: null,
    ...overrides[table],
  });

  client.enqueue(
    "profiles",
    resolve("profiles", { display_name: "عبدالله", timezone: "Asia/Riyadh" }),
  );
  client.enqueue(
    "user_stats",
    resolve("user_stats", {
      total_xp: 1650,
      xp_today: 120,
      xp_day: "2026-11-27",
      current_streak: 4,
      best_streak: 9,
      streak_last_day: "2026-11-27",
    }),
  );
  client.enqueue(
    "game_progress",
    resolve("game_progress", [
      {
        game: "sudoku",
        best_level: 0,
        best_score: 0,
        best_length: 0,
        solves: 4,
        plays: 5,
        unlocked: { "6": true, "9": false },
      },
    ]),
  );
  client.enqueue(
    "achievements",
    resolve("achievements", [
      { key: "first_result", title: "أول نتيجة", description: "أول لعبة" },
      { key: "streak_3", title: "ثلاثة أيام", description: "سلسلة 3" },
    ]),
  );
  client.enqueue(
    "user_achievements",
    resolve("user_achievements", [
      {
        achievement_key: "first_result",
        unlocked_at: "2026-11-25T10:00:00Z",
      },
    ]),
  );
  client.enqueue(
    "daily_challenge_completions",
    resolve("daily_challenge_completions", {
      challenge_date: "2026-11-27",
    }),
  );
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
    enqueueMeQueries(client);

    const response = await me();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(meResponseSchema.parse(await response.json())).toEqual({
      profile: { displayName: "عبدالله", timezone: "Asia/Riyadh" },
      xp: { total: 1650, today: 120, day: "2026-11-27" },
      rank: {
        level: 4,
        name: "متنبّه",
        threshold: 1500,
        next: { level: 5, name: "فطِن", threshold: 2500 },
        xpToNext: 850,
      },
      streak: { current: 4, best: 9, lastDay: "2026-11-27" },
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
        status: "done",
      },
    });
  });

  it("describes a fresh account with honest zeroed values", async () => {
    const client = useClient();
    enqueueMeQueries(client, {
      profiles: { data: null },
      user_stats: { data: null },
      game_progress: { data: [] },
      achievements: { data: [] },
      user_achievements: { data: [] },
      daily_challenge_completions: { data: null },
    });

    const response = await me();

    expect(response.status).toBe(200);
    const body = meResponseSchema.parse(await response.json());
    expect(body.profile.displayName).toBeNull();
    expect(body.xp).toEqual({ total: 0, today: 0, day: null });
    expect(body.rank.level).toBe(1);
    expect(body.streak).toEqual({ current: 0, best: 0, lastDay: null });
    expect(body.progress).toEqual([]);
    expect(body.achievements).toEqual([]);
    expect(body.dailyChallenge.status).toBe("pending");
  });

  it("maps database failures to the typed 500", async () => {
    const client = useClient();
    client.enqueue("profiles", {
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
