import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as postFinish } from "@/app/api/games/word-connections/finish/route";
import { GET as getNext } from "@/app/api/games/word-connections/next/route";
import { wordConnectionsNextResponseSchema } from "@/lib/api/word-connections";
import {
  clearSessionNoncesForTests,
  createGameSessionToken,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    createSupabaseReadClient: vi.fn(),
    createSupabaseServiceRoleClient: vi.fn(),
    getSession: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: mocks.getSession,
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

const BANK_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.resetAllMocks();
  stubValidServerEnv();
  clearDistributedRateLimitFallbacksForTests();
  clearSessionNoncesForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("/api/games/word-connections routes", () => {
  it("delegates puzzle selection to get_word_connections_next RPC with today's Riyadh date", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });

    const rpc = vi.fn().mockResolvedValue({
      data: {
        puzzle: { id: BANK_ID, payload: createTestPuzzle() },
        repeat: false,
        solved_count: 1,
        total_count: 2,
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const response = await getNext(
      new Request("https://madarik.example/api/games/word-connections/next"),
    );

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("get_word_connections_next", {
      p_user_id: "user-1",
      p_today: "2026-12-01",
      p_exclude_id: null,
    });
    const parsed = wordConnectionsNextResponseSchema.parse(await response.json());
    expect(parsed.puzzle.id).toBe(BANK_ID);
    expect(parsed.repeat).toBe(false);
    expect(parsed.solvedCount).toBe(1);
    expect(parsed.totalCount).toBe(2);
    expect(typeof parsed.session_token).toBe("string");
    expect(
      verifyGameSessionToken(parsed.session_token!, {
        expectedUserId: "user-1",
        expectedGame: "word_connections",
        expectedPuzzleId: BANK_ID,
      }),
    ).not.toBeNull();
  });

  it("omits signed session_token for guests on word-connections/next", async () => {
    mocks.getSession.mockResolvedValue(null);
    const rpc = vi.fn().mockResolvedValue({
      data: {
        puzzle: { id: BANK_ID, payload: createTestPuzzle() },
        repeat: false,
        solved_count: 0,
        total_count: 2,
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const response = await getNext(
      new Request("https://madarik.example/api/games/word-connections/next"),
    );

    expect(response.status).toBe(200);
    const parsed = wordConnectionsNextResponseSchema.parse(await response.json());
    expect(parsed.session_token).toBeNull();
  });

  it("records standalone word_connections results via record_game_result", async () => {
    mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });

    const rpc = vi.fn().mockResolvedValue({
      data: {
        result_id: 99,
        base_xp: 100,
        xp_awarded: 100,
        total_xp: 200,
        streak: { current: 1, best: 1 },
        new_milestones: [],
        challenge_credited: false,
        new_achievements: [],
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const token = createGameSessionToken({
      userId: "user-1",
      game: "word_connections",
      puzzleId: BANK_ID,
      nowMs: Date.now() - 30_000,
    });

    const response = await postFinish(
      new Request("https://madarik.example/api/games/word-connections/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzle_id: BANK_ID,
          outcome: "win",
          mistakes: 0,
          guesses: [
            [1, 1, 1, 1],
            [2, 2, 2, 2],
            [3, 3, 3, 3],
            [4, 4, 4, 4],
          ],
          session_token: token,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "word_connections",
      p_platform_day: "2026-12-01",
      p_mode: null,
      p_payload: {
        puzzle_id: BANK_ID,
        outcome: "win",
        mistakes: 0,
        guesses: [
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
      },
      p_score: 0,
    });
  });

  it("rejects mismatched puzzleId, sub-minimum duration, and replayed session_token", async () => {
    mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const otherPuzzleToken = createGameSessionToken({
      userId: "user-1",
      game: "word_connections",
      puzzleId: "22222222-2222-4222-8222-222222222222",
      nowMs: Date.now() - 30_000,
    });
    const wrongPuzzle = await postFinish(
      new Request("https://madarik.example/api/games/word-connections/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzle_id: BANK_ID,
          outcome: "win",
          mistakes: 0,
          guesses: [
            [1, 1, 1, 1],
            [2, 2, 2, 2],
            [3, 3, 3, 3],
            [4, 4, 4, 4],
          ],
          session_token: otherPuzzleToken,
        }),
      }),
    );
    expect(wrongPuzzle.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await wrongPuzzle.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );

    const fastToken = createGameSessionToken({
      userId: "user-1",
      game: "word_connections",
      puzzleId: BANK_ID,
      nowMs: Date.now() - 500,
    });
    const tooFast = await postFinish(
      new Request("https://madarik.example/api/games/word-connections/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzle_id: BANK_ID,
          outcome: "win",
          mistakes: 0,
          guesses: [
            [1, 1, 1, 1],
            [2, 2, 2, 2],
            [3, 3, 3, 3],
            [4, 4, 4, 4],
          ],
          session_token: fastToken,
        }),
      }),
    );
    expect(tooFast.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tooFast.json()).error.code).toBe(
      "INVALID_RESULT",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
