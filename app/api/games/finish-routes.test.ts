import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
    getServerEnv: vi.fn(),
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

vi.mock("@/lib/env.server", () => ({
  getServerEnv: mocks.getServerEnv,
}));

import { POST as dailyFinish } from "@/app/api/games/daily/finish/route";
import { POST as matrixFinish } from "@/app/api/games/matrix/finish/route";
import { POST as nBackFinish } from "@/app/api/games/n-back/finish/route";
import { POST as reverseRecallFinish } from "@/app/api/games/reverse-recall/finish/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  clearSessionNoncesForTests,
  createGameSessionToken,
  type ClientScoredGameKey,
} from "@/lib/api/game-session-token";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SUMMARY = {
  result_id: 12,
  base_xp: 100,
  xp_awarded: 100,
  total_xp: 100,
  streak: { current: 1, best: 1 },
  new_milestones: [],
  challenge_credited: false,
  new_achievements: ["first_result"],
};

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function mintToken(
  game: ClientScoredGameKey,
  options?: {
    userId?: string;
    day?: "2026-11-27";
    ageMs?: number;
    draftCount?: number;
  },
): string {
  return createGameSessionToken({
    userId: options?.userId ?? "user-1",
    game,
    ...(options?.day !== undefined ? { day: options.day } : {}),
    ...(options?.draftCount !== undefined ? { draftCount: options.draftCount } : {}),
    nowMs: Date.now() - (options?.ageMs ?? 120_000),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  clearSessionNoncesForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getServerEnv.mockReturnValue({
    MADARIK_LAUNCH_DATE: "2026-11-23",
    BETTER_AUTH_SECRET: "test-secret-012345678901234567890123",
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("guest and payload guards", () => {
  it("answers every finish route with a typed 401 for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const routes = [
      [dailyFinish, "/api/games/daily/finish", { outcome: "win", mistakes: 0 }],
      [matrixFinish, "/api/games/matrix/finish", { best_level: 3 }],
      [
        nBackFinish,
        "/api/games/n-back/finish",
        { level: 2, correct: 10, decisions: 24 },
      ],
      [
        reverseRecallFinish,
        "/api/games/reverse-recall/finish",
        { levels_completed: 2, best_length: 5 },
      ],
    ] as const;

    for (const [route, path, body] of routes) {
      const response = await route(post(path, body));

      expect(response.status).toBe(401);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "UNAUTHORIZED",
      );
    }

    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects invalid payloads before any progression write", async () => {
    const response = await dailyFinish(
      post("/api/games/daily/finish", { outcome: "win", mistakes: 9 }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });
});

describe("POST /api/games/daily/finish", () => {
  const plan = buildDailyStagePlan("2026-11-27");
  const fivePassedStages = plan.map((slot, index) => ({
    stageIndex: slot.stageIndex,
    game: slot.game,
    difficulty: slot.difficulty,
    passed: slot.game !== "sudoku" && slot.game !== "logic_grid" && index !== 0,
    mistakes: index === 0 ? 1 : 0,
    timeMs: 10_000,
  }));
  const expectedStrippedFive = fivePassedStages.map((s) => ({ ...s }));
  const expectedPassedCount = fivePassedStages.filter((s) => s.passed).length;

  it("records the 6-stage result through record_game_result", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });
    client.enqueue("daily_drafts", { data: null, error: null });

    const response = await dailyFinish(
      post("/api/games/daily/finish", {
        outcome: "loss",
        stages_passed: expectedPassedCount,
        total_mistakes: 1,
        elapsed_ms: 65_000,
        stages: fivePassedStages,
        session_token: mintToken("daily_puzzle", { day: "2026-11-27" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(SUMMARY);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "daily_puzzle",
      p_platform_day: "2026-11-27",
      p_mode: null,
      p_payload: {
        outcome: "loss",
        stages_passed: expectedPassedCount,
        total_mistakes: 1,
        elapsed_ms: 65_000,
        stages: expectedStrippedFive,
      },
      p_score: expectedPassedCount,
    });
  });

  it("clears today's draft after a successful record", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });
    const draftQuery = client.enqueue("daily_drafts", {
      data: null,
      error: null,
    });

    await dailyFinish(
      post("/api/games/daily/finish", {
        outcome: "loss",
        stages_passed: expectedPassedCount,
        total_mistakes: 1,
        stages: fivePassedStages,
        session_token: mintToken("daily_puzzle", { day: "2026-11-27" }),
      }),
    );

    expect(draftQuery.delete).toHaveBeenCalledTimes(1);
    expect(draftQuery.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(draftQuery.eq).toHaveBeenCalledWith("platform_day", "2026-11-27");
  });

  it("rejects an internally inconsistent record", async () => {
    useClient();

    const response = await dailyFinish(
      post("/api/games/daily/finish", {
        outcome: "win",
        stages_passed: expectedPassedCount,
        total_mistakes: 1,
        stages: fivePassedStages,
        session_token: mintToken("daily_puzzle", { day: "2026-11-27" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });

  it("maps a second daily submission to 409", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "DAILY_RESULT_EXISTS: already recorded" },
    });

    const response = await dailyFinish(
      post("/api/games/daily/finish", {
        outcome: "loss",
        stages_passed: expectedPassedCount,
        total_mistakes: 1,
        stages: fivePassedStages,
        session_token: mintToken("daily_puzzle", { day: "2026-11-27" }),
      }),
    );

    expect(response.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_RESULT_EXISTS",
    );
  });
});

describe("POST /api/games/matrix/finish", () => {
  it("sends the best level as the result payload", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 7,
        session_token: mintToken("matrix"),
      }),
    );

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "matrix",
      p_platform_day: "2026-11-27",
      p_mode: null,
      p_payload: { best_level: 7 },
      p_score: 0,
    });
  });

  it("rejects sub-minimum elapsed durations, replayed nonces, and burst submissions", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const tooFast = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 8,
        session_token: mintToken("matrix", { ageMs: 500 }),
      }),
    );
    expect(tooFast.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tooFast.json()).error.code).toBe(
      "INVALID_RESULT",
    );
    expect(client.rpc).not.toHaveBeenCalled();

    const replayToken = mintToken("matrix");
    const first = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 4,
        session_token: replayToken,
      }),
    );
    expect(first.status).toBe(200);

    const replay = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 4,
        session_token: replayToken,
      }),
    );
    expect(replay.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await replay.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(client.rpc).toHaveBeenCalledTimes(1);
  });

  it("releases the claimed nonce when recording fails with a retryable 500 error", async () => {
    const client = useClient();
    const token = mintToken("matrix");
    vi.spyOn(console, "error").mockImplementation(() => {});

    client.rpc
      .mockResolvedValueOnce({
        data: null,
        error: { message: "transient connection reset" },
      })
      .mockResolvedValueOnce({ data: SUMMARY, error: null });

    const failed = await matrixFinish(
      post("/api/games/matrix/finish", { best_level: 3, session_token: token }),
    );
    expect(failed.status).toBe(500);

    const retried = await matrixFinish(
      post("/api/games/matrix/finish", { best_level: 3, session_token: token }),
    );
    expect(retried.status).toBe(200);
    vi.restoreAllMocks();
  });
});

describe("POST /api/games/n-back/finish", () => {
  it("sends the level as the mode and the counters as facts", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await nBackFinish(
      post("/api/games/n-back/finish", {
        level: 3,
        correct: 20,
        decisions: 24,
        session_token: mintToken("n_back"),
      }),
    );

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "n_back",
      p_platform_day: "2026-11-27",
      p_mode: "3",
      p_payload: { level: 3, correct: 20, decisions: 24 },
      p_score: 0,
    });
  });

  it("maps ADAPTIVE_LOCKED to 403", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "ADAPTIVE_LOCKED: N-Back 3 is not unlocked yet" },
    });

    const response = await nBackFinish(
      post("/api/games/n-back/finish", {
        level: 3,
        correct: 20,
        decisions: 24,
        session_token: mintToken("n_back"),
      }),
    );

    expect(response.status).toBe(403);
  });

  it("rate limits excessive n-back finish posts per user with Retry-After", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    for (let i = 0; i < 6; i += 1) {
      const okRes = await nBackFinish(
        post("/api/games/n-back/finish", {
          level: 2,
          correct: 20,
          decisions: 24,
          session_token: mintToken("n_back"),
        }),
      );
      expect(okRes.status).toBe(200);
    }

    const blocked = await nBackFinish(
      post("/api/games/n-back/finish", {
        level: 2,
        correct: 20,
        decisions: 24,
        session_token: mintToken("n_back"),
      }),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(gameErrorResponseSchema.parse(await blocked.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });
});

describe("POST /api/games/reverse-recall/finish", () => {
  it("records the session even with zero completed levels", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await reverseRecallFinish(
      post("/api/games/reverse-recall/finish", {
        levels_completed: 0,
        best_length: 3,
        session_token: mintToken("reverse_recall"),
      }),
    );

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "reverse_recall",
      p_platform_day: "2026-11-27",
      p_mode: null,
      p_payload: { levels_completed: 0, best_length: 3 },
      p_score: 0,
    });
  });

  it("rejects tampered tokens and sub-minimum durations", async () => {
    useClient();
    const tooFast = await reverseRecallFinish(
      post("/api/games/reverse-recall/finish", {
        levels_completed: 5,
        best_length: 8,
        session_token: mintToken("reverse_recall", { ageMs: 2_000 }),
      }),
    );
    expect(tooFast.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tooFast.json()).error.code).toBe(
      "INVALID_RESULT",
    );

    const wrongUser = await reverseRecallFinish(
      post("/api/games/reverse-recall/finish", {
        levels_completed: 0,
        best_length: 3,
        session_token: mintToken("reverse_recall", { userId: "user-other" }),
      }),
    );
    expect(wrongUser.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await wrongUser.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });
});

describe("failure handling", () => {
  it("hides an unexpected configuration failure behind the typed 500", async () => {
    mocks.createSupabaseServiceRoleClient.mockImplementation(() => {
      throw new Error("missing service-role key");
    });

    const response = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 2,
        session_token: mintToken("matrix"),
      }),
    );

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });

  it("rejects an rpc summary that does not match the contract", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: { total_xp: "lots" }, error: null });

    const response = await matrixFinish(
      post("/api/games/matrix/finish", {
        best_level: 2,
        session_token: mintToken("matrix"),
      }),
    );

    expect(response.status).toBe(500);
  });
});
