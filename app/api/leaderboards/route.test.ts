import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  requireUser: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

import { GET as leaderboards } from "@/app/api/leaderboards/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

function get(query: string): Request {
  return new Request(`http://localhost/api/leaderboards${query}`);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/leaderboards", () => {
  it("rejects unknown games and categories without a database call", async () => {
    for (const query of ["?game=chess", "?game=sudoku", "?game=matrix&category=4"]) {
      const response = await leaderboards(get(query));

      expect(response.status).toBe(400);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "INVALID_PAYLOAD",
      );
    }

    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("serves the board rows computed by the SQL function", async () => {
    const mock = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
    mock.rpc.mockResolvedValue({
      data: [
        {
          userId: "user-1",
          displayName: "لاعب",
          value: 12,
          achievedAt: "2026-11-24T10:00:00Z",
        },
        {
          userId: "user-2",
          displayName: "منافس",
          value: 9,
          achievedAt: "2026-11-23T10:00:00Z",
        },
      ],
      error: null,
    });

    const response = await leaderboards(get("?game=matrix"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      game: "matrix",
      category: null,
      rows: [
        { displayName: "لاعب", value: 12, achievedAt: "2026-11-24T10:00:00Z" },
        { displayName: "منافس", value: 9, achievedAt: "2026-11-23T10:00:00Z" },
      ],
    });
    expect(mock.rpc).toHaveBeenCalledWith("get_leaderboard", {
      p_game: "matrix",
      p_category: null,
      p_week_start: null,
    });
  });

  it("passes the category and pins the blitz week to the current Riyadh week", async () => {
    const mock = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
    mock.rpc.mockResolvedValue({ data: [], error: null });

    await leaderboards(get("?game=sudoku&category=9"));
    await leaderboards(get("?game=speed_blitz"));

    expect(mock.rpc.mock.calls).toEqual([
      ["get_leaderboard", { p_game: "sudoku", p_category: "9", p_week_start: null }],
      [
        "get_leaderboard",
        // Friday 2026-11-27 resolves to the Riyadh week starting Sunday 11-22.
        { p_game: "speed_blitz", p_category: null, p_week_start: "2026-11-22" },
      ],
    ]);
  });

  it("is public and works without any session", async () => {
    const mock = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
    mock.rpc.mockResolvedValue({ data: [], error: null });

    const response = await leaderboards(get("?game=reverse_recall"));

    expect(response.status).toBe(200);
    expect((await response.json()).rows).toEqual([]);
    expect(mocks.requireUser).not.toHaveBeenCalled();
  });

  it("maps a database failure to the typed error response", async () => {
    const mock = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
    mock.rpc.mockResolvedValue({
      data: null,
      error: { message: "INVALID_RESULT: unknown game" },
    });

    const response = await leaderboards(get("?game=matrix"));

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_RESULT",
    );
  });

  it("hides a malformed function result behind the typed 500", async () => {
    const mock = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
    mock.rpc.mockResolvedValue({ data: { rows: [] }, error: null });

    const response = await leaderboards(get("?game=matrix"));

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });
});
