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

import { GET as listLeagues, POST as createLeague } from "@/app/api/leagues/route";
import { POST as joinLeague } from "@/app/api/leagues/join/route";
import { GET as getLeagueLeaderboard } from "@/app/api/leagues/[id]/leaderboard/route";
import { POST as leaveLeague } from "@/app/api/leagues/[id]/leave/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import {
  joinLeagueResponseSchema,
  leagueLeaderboardsResponseSchema,
  leagueSummarySchema,
  listLeaguesResponseSchema,
} from "@/lib/leagues/leagues";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

const LEAGUE_ID = "44444444-4444-4444-8444-444444444444";

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/api/leagues routes", () => {
  it("guards all league endpoints with 401 UNAUTHORIZED for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const resList = await listLeagues();
    const resCreate = await createLeague(post("/api/leagues", { name: "نادي القمة" }));
    const resJoin = await joinLeague(
      post("/api/leagues/join", { inviteCode: "MDK48P9R" }),
    );
    const resBoard = await getLeagueLeaderboard(
      new Request(`http://localhost/api/leagues/${LEAGUE_ID}/leaderboard`),
      { params: Promise.resolve({ id: LEAGUE_ID }) },
    );
    const resLeave = await leaveLeague(post(`/api/leagues/${LEAGUE_ID}/leave`, {}), {
      params: Promise.resolve({ id: LEAGUE_ID }),
    });

    for (const response of [resList, resCreate, resJoin, resBoard, resLeave]) {
      expect(response.status).toBe(401);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "UNAUTHORIZED",
      );
    }
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("creates, lists, joins, fetches leaderboards, and leaves a private league", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      if (fn === "create_private_league") {
        return {
          data: {
            id: LEAGUE_ID,
            name: args.p_name,
            inviteCode: args.p_invite_code,
            role: "owner",
            memberCount: 1,
            maxMembers: 30,
            createdAt: "2026-12-09T12:00:00.000Z",
          },
          error: null,
        };
      }
      if (fn === "get_user_leagues") {
        return {
          data: [
            {
              id: LEAGUE_ID,
              name: "نادي الأصدقاء",
              inviteCode: "MDK48P9R",
              role: "owner",
              memberCount: 2,
              maxMembers: 30,
              createdAt: "2026-12-09T12:00:00.000Z",
            },
          ],
          error: null,
        };
      }
      if (fn === "join_private_league") {
        return {
          data: {
            id: LEAGUE_ID,
            name: "نادي الأصدقاء",
            inviteCode: "MDK48P9R",
            role: "member",
            memberCount: 2,
            maxMembers: 30,
            createdAt: "2026-12-09T12:00:00.000Z",
            alreadyMember: false,
          },
          error: null,
        };
      }
      if (fn === "get_league_leaderboards") {
        expect(args.p_today).toBe("2026-12-09");
        expect(args.p_week_start).toBe("2026-12-06");
        return {
          data: {
            league: {
              id: LEAGUE_ID,
              name: "نادي الأصدقاء",
              inviteCode: "MDK48P9R",
              role: "owner",
              memberCount: 2,
              maxMembers: 30,
              createdAt: "2026-12-09T12:00:00.000Z",
            },
            speedBlitz: [
              {
                displayName: "طارق",
                isSelf: true,
                role: "owner",
                score: 45,
                maxCombo: 9,
                achievedAt: "2026-12-09T10:00:00.000Z",
              },
            ],
            dailyPuzzle: [
              {
                displayName: "طارق",
                isSelf: true,
                role: "owner",
                played: true,
                stagesPassed: 6,
                totalMistakes: 1,
                elapsedMs: 185_000,
                achievedAt: "2026-12-09T09:00:00.000Z",
              },
            ],
          },
          error: null,
        };
      }
      if (fn === "leave_private_league") {
        return {
          data: { left: true, leagueDeleted: false },
          error: null,
        };
      }
      return { data: null, error: null };
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const createdRes = await createLeague(
      post("/api/leagues", { name: "نادي الأصدقاء" }),
    );
    expect(createdRes.status).toBe(200);
    expect(leagueSummarySchema.parse(await createdRes.json()).name).toBe(
      "نادي الأصدقاء",
    );

    const listRes = await listLeagues();
    expect(listRes.status).toBe(200);
    expect(listLeaguesResponseSchema.parse(await listRes.json()).leagues).toHaveLength(
      1,
    );

    const joinRes = await joinLeague(
      post("/api/leagues/join", { inviteCode: "mdk48p9r" }),
    );
    expect(joinRes.status).toBe(200);
    expect(joinLeagueResponseSchema.parse(await joinRes.json()).alreadyMember).toBe(
      false,
    );

    const boardRes = await getLeagueLeaderboard(
      new Request(`http://localhost/api/leagues/${LEAGUE_ID}/leaderboard`),
      { params: Promise.resolve({ id: LEAGUE_ID }) },
    );
    expect(boardRes.status).toBe(200);
    const board = leagueLeaderboardsResponseSchema.parse(await boardRes.json());
    expect(board.speedBlitz[0]?.isSelf).toBe(true);
    expect(board.dailyPuzzle[0]?.stagesPassed).toBe(6);

    const leaveRes = await leaveLeague(post(`/api/leagues/${LEAGUE_ID}/leave`, {}), {
      params: Promise.resolve({ id: LEAGUE_ID }),
    });
    expect(leaveRes.status).toBe(200);
    expect(await leaveRes.json()).toEqual({ left: true, leagueDeleted: false });
  });

  it("maps LEAGUE_FULL and LEAGUE_FORBIDDEN SQL errors cleanly", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc
      .mockResolvedValueOnce({
        data: null,
        error: { message: "LEAGUE_FULL: league has reached maximum member capacity" },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "LEAGUE_FORBIDDEN: caller is not a member of this league" },
      });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const fullRes = await joinLeague(
      post("/api/leagues/join", { inviteCode: "MDK48P9R" }),
    );
    expect(fullRes.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await fullRes.json()).error.code).toBe(
      "LEAGUE_FULL",
    );

    const forbiddenRes = await getLeagueLeaderboard(
      new Request(`http://localhost/api/leagues/${LEAGUE_ID}/leaderboard`),
      { params: Promise.resolve({ id: LEAGUE_ID }) },
    );
    expect(forbiddenRes.status).toBe(403);
    expect(gameErrorResponseSchema.parse(await forbiddenRes.json()).error.code).toBe(
      "LEAGUE_FORBIDDEN",
    );
  });
});
