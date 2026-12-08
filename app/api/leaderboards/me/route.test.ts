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

import { GET } from "@/app/api/leaderboards/me/route";
import { leaderboardMeResponseSchema } from "@/lib/api/leaderboards";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

describe("GET /api/leaderboards/me", () => {
  beforeEach(() => {
    mocks.connection.mockResolvedValue(undefined);
    mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("returns personalized rank positions for the signed-in user without CDN caching", async () => {
    const client = createSupabaseClientMock();
    const rpcResult = {
      speed_blitz: {
        isInTop20: true,
        selfRowIndex: 4,
        selfRank: 5,
        totalPlayers: 30,
        gapToTop20: null,
        selfValue: 92,
      },
      weekly_xp: {
        isInTop20: false,
        selfRowIndex: null,
        selfRank: 28,
        totalPlayers: 55,
        gapToTop20: 40,
        selfValue: 180,
      },
      xp: {
        isInTop20: false,
        selfRowIndex: null,
        selfRank: null,
        totalPlayers: 80,
        gapToTop20: null,
        selfValue: null,
      },
    };
    client.rpc.mockResolvedValue({ data: rpcResult, error: null });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(client.rpc).toHaveBeenCalledWith("get_leaderboards_me", {
      p_user: "user-1",
      p_week_start: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(leaderboardMeResponseSchema.parse(await response.json())).toEqual({
      boards: rpcResult,
    });
  });

  it("returns 500 when the RPC fails", async () => {
    const client = createSupabaseClientMock();
    client.rpc.mockResolvedValue({ data: null, error: { message: "db error" } });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const response = await GET();
    expect(response.status).toBe(500);
  });
});
