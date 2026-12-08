import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/leaderboards/route";
import { leaderboardResponseSchema } from "@/lib/api/leaderboards";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: vi.fn(),
  requireUser: vi.fn(),
  UnauthorizedError: class UnauthorizedError extends Error {},
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

function mockLeaderboardRpc(data: unknown, error: { message: string } | null = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error });
  mocks.createSupabaseServiceRoleClient.mockReturnValue({
    rpc,
  } as unknown as SupabaseClient<Database>);
  return rpc;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
});

describe("GET /api/leaderboards", () => {
  it("passes the active Riyadh week start for speed_blitz", async () => {
    const rpc = mockLeaderboardRpc([
      {
        userId: "user-1",
        displayName: "أحمد",
        value: 92,
        achievedAt: "2026-12-01T10:00:00.000Z",
      },
    ]);

    const response = await GET(
      new Request("https://madarik.example/api/leaderboards?game=speed_blitz"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    );
    expect(rpc).toHaveBeenCalledWith("get_leaderboard", {
      p_game: "speed_blitz",
      p_category: null,
      p_week_start: "2026-11-29",
    });
    expect(leaderboardResponseSchema.parse(await response.json())).toEqual({
      game: "speed_blitz",
      category: null,
      rows: [
        {
          displayName: "أحمد",
          value: 92,
          achievedAt: "2026-12-01T10:00:00.000Z",
        },
      ],
    });
  });

  it("queries cumulative total_xp leaderboard when game=xp", async () => {
    const rpc = mockLeaderboardRpc([
      {
        userId: "user-2",
        displayName: "سارة",
        value: 1450,
        achievedAt: "2026-12-01T11:00:00.000Z",
      },
    ]);

    const response = await GET(
      new Request("https://madarik.example/api/leaderboards?game=xp"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    );
    expect(rpc).toHaveBeenCalledWith("get_leaderboard", {
      p_game: "xp",
      p_category: null,
      p_week_start: null,
    });
    expect(leaderboardResponseSchema.parse(await response.json())).toEqual({
      game: "xp",
      category: null,
      rows: [
        {
          displayName: "سارة",
          value: 1450,
          achievedAt: "2026-12-01T11:00:00.000Z",
        },
      ],
    });
  });

  it("queries weekly_xp with the current Asia/Riyadh week start", async () => {
    const rpc = mockLeaderboardRpc([
      {
        userId: "user-3",
        displayName: "نورة",
        value: 480,
        achievedAt: "2026-12-08T09:00:00.000Z",
      },
    ]);

    const response = await GET(
      new Request("https://madarik.example/api/leaderboards?game=weekly_xp"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    );
    expect(rpc).toHaveBeenCalledWith("get_leaderboard", {
      p_game: "weekly_xp",
      p_category: null,
      p_week_start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(leaderboardResponseSchema.parse(await response.json())).toEqual({
      game: "weekly_xp",
      category: null,
      rows: [
        {
          displayName: "نورة",
          value: 480,
          achievedAt: "2026-12-08T09:00:00.000Z",
        },
      ],
    });
  });

  it("rejects removed games and extra categories", async () => {
    const rpc = mockLeaderboardRpc([]);

    for (const url of [
      "https://madarik.example/api/leaderboards?game=matrix",
      "https://madarik.example/api/leaderboards?game=sudoku&category=4",
      "https://madarik.example/api/leaderboards?game=logic_grid&category=3",
      "https://madarik.example/api/leaderboards?game=n_back&category=2",
      "https://madarik.example/api/leaderboards?game=reverse_recall",
      "https://madarik.example/api/leaderboards?game=xp&category=all",
      "https://madarik.example/api/leaderboards?game=weekly_xp&category=all",
    ]) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(400);
    }

    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns INTERNAL_ERROR when the RPC fails with an unexpected error", async () => {
    mockLeaderboardRpc(null, { message: "boom" });

    const response = await GET(
      new Request("https://madarik.example/api/leaderboards?game=xp"),
    );

    expect(response.status).toBe(500);
  });
});
