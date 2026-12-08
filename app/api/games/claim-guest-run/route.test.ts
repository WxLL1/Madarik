import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
    getServerEnv: vi.fn(),
    getCachedDailyBundle: vi.fn(),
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

vi.mock("@/lib/api/public-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/public-cache")>();
  return {
    ...actual,
    getCachedDailyBundle: mocks.getCachedDailyBundle,
  };
});

import { POST as claimGuestRun } from "@/app/api/games/claim-guest-run/route";
import { POST as prepareGuestClaim } from "@/app/api/games/guest/prepare-claim/route";
import { POST as startGuestSession } from "@/app/api/games/guest/session/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearSessionNoncesForTests } from "@/lib/api/game-session-token";
import {
  claimGuestRunResponseSchema,
  guestSessionStartResponseSchema,
  prepareGuestClaimResponseSchema,
} from "@/lib/api/guest-claim-schemas";
import {
  createGuestClaimToken,
  createGuestStartToken,
  GUEST_CLAIM_TTL_MS,
} from "@/lib/api/guest-claim-token";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import { createSudokuChallengeToken } from "@/lib/api/sudoku-challenge-token";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SUMMARY = {
  result_id: 42,
  base_xp: 80,
  xp_awarded: 80,
  total_xp: 180,
  streak: { current: 2, best: 2 },
  new_milestones: [],
  challenge_credited: false,
  new_achievements: [],
};

const VALID_4X4_SUDOKU = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1] as const;

let ipCounter = 1;
function post(path: string, body: unknown): Request {
  ipCounter += 1;
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `198.51.100.${ipCounter}`,
    },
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
  vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
  clearSessionNoncesForTests();
  clearDistributedRateLimitFallbacksForTests();
  stubValidServerEnv();
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
  mocks.getServerEnv.mockReturnValue({
    MADARIK_LAUNCH_DATE: "2026-11-23",
    BETTER_AUTH_SECRET: "test-secret-012345678901234567890123",
  });
  mocks.getCachedDailyBundle.mockRejectedValue(new Error("no cache in test"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("E3.2 guest proof routes & POST /api/games/claim-guest-run", () => {
  it("rejects unauthenticated callers with 401 UNAUTHORIZED", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const claimToken = createGuestClaimToken({
      nonce: "123e4567-e89b-42d3-a456-426614174010",
      game: "matrix",
      mode: null,
      score: 0,
      payload: { best_level: 4 },
    });

    const response = await claimGuestRun(
      post("/api/games/claim-guest-run", { claim_token: claimToken }),
    );

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("claims Speed Blitz via guest_token, credits XP, writes closed blitz_runs row, and blocks replay", async () => {
    const client = useClient();
    // 1. blitz_runs count query (< 12/day)
    client.enqueue("blitz_runs", { data: null, count: 2, error: null });
    // 2. record_game_result rpc
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });
    // 3. blitz_runs closed insert
    const blitzInsert = client.enqueue("blitz_runs", { data: null, error: null });

    const guestToken = signGuestBlitzRunToken({
      v: 1,
      nonce: "123e4567-e89b-42d3-a456-426614174011",
      issuedIds: [11, 12, 13],
      answeredIds: [11, 12],
      startedAtMs: Date.now() - 92_000,
      score: 18,
      combo: 2,
      maxCombo: 5,
      correct: 8,
      wrong: 1,
    });

    const first = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "speed_blitz",
        guest_token: guestToken,
      }),
    );

    expect(first.status).toBe(200);
    expect(claimGuestRunResponseSchema.parse(await first.json())).toEqual({
      claimed: true,
      game: "speed_blitz",
      summary: SUMMARY,
    });
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "speed_blitz",
      p_platform_day: "2026-12-08",
      p_mode: null,
      p_payload: { max_combo: 5, correct: 8, wrong: 1 },
      p_score: 18,
    });
    expect(blitzInsert.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "user-1",
        status: "closed",
        score: 18,
        max_combo: 5,
        correct: 8,
        wrong: 1,
        question_ids: [11, 12, 13],
        answered_ids: [11, 12],
      }),
    );

    // Replay same guest_token must fail with 409 CLAIM_ALREADY_USED
    client.enqueue("blitz_runs", { data: null, count: 3, error: null });
    const replay = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "speed_blitz",
        guest_token: guestToken,
      }),
    );
    expect(replay.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await replay.json()).error.code).toBe(
      "CLAIM_ALREADY_USED",
    );
  });

  it("claims Sudoku via challenge_token + solution and rejects wrong solution or replay", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const challenge = createSudokuChallengeToken({
      userId: null,
      size: 4,
      solution: [...VALID_4X4_SUDOKU],
      nonce: "123e4567-e89b-42d3-a456-426614174012",
      issuedAtMs: Date.now() - 60_000,
    });

    const wrongGrid = [...VALID_4X4_SUDOKU];
    wrongGrid[0] = 2;

    const mismatch = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "sudoku",
        challenge_token: challenge,
        solution: wrongGrid,
      }),
    );
    expect(mismatch.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await mismatch.json()).error.code).toBe(
      "SOLUTION_MISMATCH",
    );

    const ok = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "sudoku",
        challenge_token: challenge,
        solution: [...VALID_4X4_SUDOKU],
      }),
    );
    expect(ok.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "sudoku",
      p_platform_day: "2026-12-08",
      p_mode: "4",
      p_payload: { challenge_nonce: "123e4567-e89b-42d3-a456-426614174012" },
      p_score: 0,
    });

    // Reusing the same challenge_token via prepare-claim must share the origin nonce and replay-block!
    const prepared = await prepareGuestClaim(
      post("/api/games/guest/prepare-claim", {
        game: "sudoku",
        challenge_token: challenge,
        solution: [...VALID_4X4_SUDOKU],
      }),
    );
    expect(prepared.status).toBe(200);
    const { claim_token: claimToken } = prepareGuestClaimResponseSchema.parse(
      await prepared.json(),
    );

    const replay = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "sudoku",
        claim_token: claimToken,
      }),
    );
    expect(replay.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await replay.json()).error.code).toBe(
      "CLAIM_ALREADY_USED",
    );
  });

  it("rejects expired (>15m), tampered, and cross-game claim tokens", async () => {
    useClient();

    const issuedAt = Date.now() - GUEST_CLAIM_TTL_MS - 1_000;
    const expiredClaimToken = createGuestClaimToken({
      nonce: "123e4567-e89b-42d3-a456-426614174013",
      game: "matrix",
      mode: null,
      score: 0,
      payload: { best_level: 6 },
      nowMs: issuedAt,
    });

    const expiredRes = await claimGuestRun(
      post("/api/games/claim-guest-run", { claim_token: expiredClaimToken }),
    );
    expect(expiredRes.status).toBe(410);
    expect(gameErrorResponseSchema.parse(await expiredRes.json()).error.code).toBe(
      "CLAIM_EXPIRED",
    );

    const validClaimToken = createGuestClaimToken({
      nonce: "123e4567-e89b-42d3-a456-426614174014",
      game: "matrix",
      mode: null,
      score: 0,
      payload: { best_level: 6 },
    });

    const [encoded, sig] = validClaimToken.split(".");
    const tampered = `${encoded}.${sig!.slice(0, -1)}${sig!.endsWith("a") ? "b" : "a"}`;
    const tamperedRes = await claimGuestRun(
      post("/api/games/claim-guest-run", { claim_token: tampered }),
    );
    expect(tamperedRes.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tamperedRes.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );

    const crossGameRes = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "n_back",
        claim_token: validClaimToken,
      }),
    );
    expect(crossGameRes.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await crossGameRes.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );

    // Expired direct speed_blitz guest_token must return 410 CLAIM_EXPIRED
    const expiredBlitz = signGuestBlitzRunToken({
      v: 1,
      nonce: "123e4567-e89b-42d3-a456-426614174015",
      issuedIds: [1],
      answeredIds: [],
      startedAtMs: Date.now() - GUEST_CLAIM_TTL_MS - 1_000,
      score: 5,
      combo: 0,
      maxCombo: 2,
      correct: 3,
      wrong: 1,
    });
    const expiredBlitzRes = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "speed_blitz",
        guest_token: expiredBlitz,
      }),
    );
    expect(expiredBlitzRes.status).toBe(410);
    expect(gameErrorResponseSchema.parse(await expiredBlitzRes.json()).error.code).toBe(
      "CLAIM_EXPIRED",
    );
  });

  it("verifies and credits daily_puzzle, logic_grid, word_connections, matrix, n_back, and reverse_recall", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    // 1. Word Connections flow: guest/session -> prepare-claim -> claim-guest-run
    const wcPuzzleId = "123e4567-e89b-42d3-a456-426614174099";
    const wcSessionRes = await startGuestSession(
      post("/api/games/guest/session", {
        game: "word_connections",
        puzzle_id: wcPuzzleId,
      }),
    );
    expect(wcSessionRes.status).toBe(200);
    const { guest_start_token: wcStart } = guestSessionStartResponseSchema.parse(
      await wcSessionRes.json(),
    );

    vi.advanceTimersByTime(10_000);
    const wcPrepareRes = await prepareGuestClaim(
      post("/api/games/guest/prepare-claim", {
        game: "word_connections",
        guest_start_token: wcStart,
        puzzle_id: wcPuzzleId,
        outcome: "win",
        mistakes: 1,
        elapsed_ms: 10_000,
        guesses: [
          [1, 1, 1, 1],
          [1, 2, 3, 4],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
      }),
    );
    expect(wcPrepareRes.status).toBe(200);
    const wcPrepared = prepareGuestClaimResponseSchema.parse(await wcPrepareRes.json());

    const wcClaimRes = await claimGuestRun(
      post("/api/games/claim-guest-run", { claim_token: wcPrepared.claim_token }),
    );
    expect(wcClaimRes.status).toBe(200);

    // 2. Logic Grid direct solution verification
    const logicStart = createGuestStartToken({
      game: "logic_grid",
      logicPuzzleId: 77,
    });
    const logicMapping = { سارة: { المدينة: "الرياض" } };
    client.enqueue("logic_puzzles", {
      data: { size: 3, solution: logicMapping },
      error: null,
    });

    const logicClaim = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        game: "logic_grid",
        guest_start_token: logicStart,
        puzzle_id: 77,
        mapping: logicMapping,
      }),
    );
    expect(logicClaim.status).toBe(200);
    expect(client.rpc).toHaveBeenLastCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "logic_grid",
      p_platform_day: "2026-12-08",
      p_mode: "3",
      p_payload: { puzzle_id: 77 },
      p_score: 0,
    });

    // 3. Matrix, N-Back, Reverse Recall claim tokens after elapsed play time
    for (const testCase of [
      {
        game: "matrix" as const,
        startAgeMs: 120_000,
        body: { best_level: 7 },
        expectedMode: null,
      },
      {
        game: "n_back" as const,
        startAgeMs: 120_000,
        body: { level: 2 as const, correct: 20, decisions: 24 },
        expectedMode: "2",
      },
      {
        game: "reverse_recall" as const,
        startAgeMs: 120_000,
        body: { levels_completed: 3, best_length: 6 },
        expectedMode: null,
      },
    ]) {
      const startToken = createGuestStartToken({
        game: testCase.game,
        nowMs: Date.now() - testCase.startAgeMs,
      });
      const prepared = await prepareGuestClaim(
        post("/api/games/guest/prepare-claim", {
          game: testCase.game,
          guest_start_token: startToken,
          ...testCase.body,
        }),
      );
      expect(prepared.status).toBe(200);
      const { claim_token } = prepareGuestClaimResponseSchema.parse(
        await prepared.json(),
      );
      const claimed = await claimGuestRun(
        post("/api/games/claim-guest-run", { claim_token }),
      );
      expect(claimed.status).toBe(200);
    }

    // 4. Daily Puzzle 6-stage bundle verifying logic_grid solution via DB and stripping proofs
    const today = "2026-12-08";
    const plan = buildDailyStagePlan(today);
    const dailyLogicMapping = [
      [0, 1, 2],
      [2, 0, 1],
    ];
    mocks.getCachedDailyBundle.mockResolvedValue({
      date: today,
      number: 16,
      stages: plan.map((slot) =>
        slot.game === "logic_grid" ? { ...slot, puzzleId: 101 } : slot,
      ),
    });
    client.enqueue("logic_puzzles", {
      data: { solution: dailyLogicMapping },
      error: null,
    });

    const dailyStart = createGuestStartToken({
      game: "daily_puzzle",
      day: today,
      nowMs: Date.now() - 180_000,
    });
    const stages = plan.map((slot, index) => ({
      stageIndex: slot.stageIndex,
      game: slot.game,
      difficulty: slot.difficulty,
      passed: slot.game !== "sudoku" && index !== 0,
      mistakes: slot.game === "sudoku" || index === 0 ? 1 : 0,
      timeMs: 15_000,
      ...(slot.game === "logic_grid" ? { logicSolution: dailyLogicMapping } : {}),
    }));
    const expectedPassed = stages.filter((s) => s.passed).length;
    const expectedMistakes = stages.reduce((sum, s) => sum + s.mistakes, 0);

    const dailyPrepared = await prepareGuestClaim(
      post("/api/games/guest/prepare-claim", {
        game: "daily_puzzle",
        guest_start_token: dailyStart,
        outcome: "loss",
        stages_passed: expectedPassed,
        total_mistakes: expectedMistakes,
        elapsed_ms: 90_000,
        stages,
      }),
    );
    expect(dailyPrepared.status).toBe(200);
    const dailyPreparedBody = prepareGuestClaimResponseSchema.parse(
      await dailyPrepared.json(),
    );

    const dailyClaim = await claimGuestRun(
      post("/api/games/claim-guest-run", {
        claim_token: dailyPreparedBody.claim_token,
      }),
    );
    expect(dailyClaim.status).toBe(200);
    expect(claimGuestRunResponseSchema.parse(await dailyClaim.json()).game).toBe(
      "daily_puzzle",
    );
  });
});
