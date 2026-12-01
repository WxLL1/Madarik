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

beforeEach(() => {
  vi.resetAllMocks();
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
      post("/api/games/matrix/finish", { best_level: 7 }),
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
      }),
    );

    expect(response.status).toBe(403);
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
});

describe("failure handling", () => {
  it("hides an unexpected configuration failure behind the typed 500", async () => {
    mocks.createSupabaseServiceRoleClient.mockImplementation(() => {
      throw new Error("missing service-role key");
    });

    const response = await matrixFinish(
      post("/api/games/matrix/finish", { best_level: 2 }),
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
      post("/api/games/matrix/finish", { best_level: 2 }),
    );

    expect(response.status).toBe(500);
  });
});
