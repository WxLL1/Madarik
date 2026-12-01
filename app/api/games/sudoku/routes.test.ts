import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    getSession: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: mocks.getSession,
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

import {
  GET as sudokuNext,
  SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS,
} from "@/app/api/games/sudoku/next/route";
import { POST as sudokuSubmit } from "@/app/api/games/sudoku/submit/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { sudokuNextResponseSchema } from "@/lib/api/sudoku";
import {
  SUDOKU_CHALLENGE_TOKEN_TTL_MS,
  createSudokuChallengeToken,
  verifySudokuChallengeToken,
} from "@/lib/api/sudoku-challenge-token";
import { countSolutions, type SudokuSize } from "@/lib/game/sudoku";
import { generateUniqueSudoku } from "@/lib/game/sudoku-generator";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SAMPLE_4X4_GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];
const SAMPLE_4X4_SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

const SUMMARY = {
  result_id: 3,
  base_xp: 40,
  xp_awarded: 40,
  total_xp: 40,
  streak: { current: 1, best: 1 },
  new_milestones: [],
  challenge_credited: true,
  new_achievements: ["first_result"],
};

let nextGuestIpOctet = 1;
function guestIp(): string {
  const ip = `198.51.100.${nextGuestIpOctet}`;
  nextGuestIpOctet += 1;
  return ip;
}

function get(path: string, ip?: string): Request {
  return new Request(`http://localhost${path}`, {
    headers: ip === undefined ? undefined : { "x-forwarded-for": ip },
  });
}

function submit(body: unknown): Request {
  return new Request("http://localhost/api/games/sudoku/submit", {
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
  stubValidServerEnv();
  mocks.connection.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/games/sudoku/next", () => {
  it("generates unique 4×4 puzzles for guests with zero Supabase calls", async () => {
    mocks.getSession.mockResolvedValue(null);

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4", guestIp()));

    expect(response.status).toBe(200);
    const raw = await response.json();
    expect(raw).not.toHaveProperty("puzzle.solution");
    expect(JSON.stringify(raw)).not.toContain("solution");

    const body = sudokuNextResponseSchema.parse(raw);
    expect(body.repeat).toBe(false);
    expect(body.puzzle.size).toBe(4);
    expect(countSolutions(body.puzzle.payload.givens, 4, 2)).toBe(1);
    expect(body.unlocks).toEqual({
      unlocked: { "4": true, "6": false, "9": false },
      solves: { "4": 0, "6": 0, "9": 0 },
      remainingToNext: 3,
    });

    const verified = verifySudokuChallengeToken(body.puzzle.challenge_token, {
      expectedUserId: null,
      expectedSize: 4,
    });
    expect(verified).not.toBeNull();
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("locks 6×6 and 9×9 for guests with remainingToNext = 3 and zero DB calls", async () => {
    mocks.getSession.mockResolvedValue(null);

    for (const size of ["6", "9"] as const) {
      const response = await sudokuNext(
        get(`/api/games/sudoku/next?size=${size}`, guestIp()),
      );

      expect(response.status).toBe(403);
      const body = gameErrorResponseSchema.parse(await response.json());
      expect(body.error.code).toBe("ADAPTIVE_LOCKED");
      expect(body.error.details).toEqual({ remainingToNext: 3 });
    }

    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rate-limits excessive guest puzzle fetches by IP without hitting Supabase", async () => {
    mocks.getSession.mockResolvedValue(null);
    const ip = guestIp();

    for (let count = 0; count < SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS; count += 1) {
      const ok = await sudokuNext(get("/api/games/sudoku/next?size=4", ip));
      expect(ok.status).toBe(200);
    }

    const limited = await sudokuNext(get("/api/games/sudoku/next?size=4", ip));
    expect(limited.status).toBe(429);
    expect(gameErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      "RATE_LIMITED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects a size outside 4/6/9 before touching the database", async () => {
    const response = await sudokuNext(get("/api/games/sudoku/next?size=5"));

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("locks 6×6 and 9×9 until adaptive thresholds are met", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [{ mode: "4" }], error: null });

    const locked6 = await sudokuNext(get("/api/games/sudoku/next?size=6"));
    expect(locked6.status).toBe(403);
    expect(gameErrorResponseSchema.parse(await locked6.json()).error).toMatchObject({
      code: "ADAPTIVE_LOCKED",
      details: { remainingToNext: 2 },
    });
    expect(client.from).toHaveBeenCalledTimes(1);
    expect(client.from).toHaveBeenCalledWith("game_results");

    client.enqueue("game_results", {
      data: [{ mode: "4" }, { mode: "4" }, { mode: "4" }, { mode: "6" }, { mode: "6" }],
      error: null,
    });

    const locked9 = await sudokuNext(get("/api/games/sudoku/next?size=9"));
    expect(locked9.status).toBe(403);
    expect(gameErrorResponseSchema.parse(await locked9.json()).error).toMatchObject({
      code: "ADAPTIVE_LOCKED",
      details: { remainingToNext: 1 },
    });
  });

  it("serves infinite on-demand puzzles for unlocked sizes without touching sudoku_puzzles", async () => {
    const client = useClient();
    const cases: ReadonlyArray<{
      readonly size: SudokuSize;
      readonly rows: ReadonlyArray<{ readonly mode: string }>;
      readonly expectedUnlocks: {
        readonly unlocked: { "4": boolean; "6": boolean; "9": boolean };
        readonly solves: { "4": number; "6": number; "9": number };
        readonly remainingToNext: number | null;
      };
    }> = [
      {
        size: 4,
        rows: [{ mode: "4" }],
        expectedUnlocks: {
          unlocked: { "4": true, "6": false, "9": false },
          solves: { "4": 1, "6": 0, "9": 0 },
          remainingToNext: 2,
        },
      },
      {
        size: 6,
        rows: [{ mode: "4" }, { mode: "4" }, { mode: "4" }],
        expectedUnlocks: {
          unlocked: { "4": true, "6": true, "9": false },
          solves: { "4": 3, "6": 0, "9": 0 },
          remainingToNext: 3,
        },
      },
      {
        size: 9,
        rows: [
          { mode: "4" },
          { mode: "4" },
          { mode: "4" },
          { mode: "6" },
          { mode: "6" },
          { mode: "6" },
        ],
        expectedUnlocks: {
          unlocked: { "4": true, "6": true, "9": true },
          solves: { "4": 3, "6": 3, "9": 0 },
          remainingToNext: null,
        },
      },
    ];

    for (const testCase of cases) {
      client.enqueue("game_results", { data: [...testCase.rows], error: null });

      const response = await sudokuNext(
        get(`/api/games/sudoku/next?size=${testCase.size}`),
      );
      expect(response.status).toBe(200);

      const raw = await response.json();
      expect(JSON.stringify(raw)).not.toContain("solution");

      const body = sudokuNextResponseSchema.parse(raw);
      expect(body.repeat).toBe(false);
      expect(body.puzzle.size).toBe(testCase.size);
      expect(countSolutions(body.puzzle.payload.givens, testCase.size, 2)).toBe(1);
      expect(body.unlocks).toEqual(testCase.expectedUnlocks);

      const verified = verifySudokuChallengeToken(body.puzzle.challenge_token, {
        expectedUserId: "user-1",
        expectedSize: testCase.size,
      });
      expect(verified).not.toBeNull();
    }

    expect(client.from).not.toHaveBeenCalledWith("sudoku_puzzles");
  });

  it("maps game_results read failures to PUZZLE_UNAVAILABLE", async () => {
    const client = useClient();
    client.enqueue("game_results", {
      data: null,
      error: { message: "database unavailable" },
    });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4"));

    expect(response.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
  });
});

describe("POST /api/games/sudoku/submit", () => {
  it("answers guests with a typed 401", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await sudokuSubmit(
      submit({ challenge_token: "token", solution: SAMPLE_4X4_GIVENS }),
    );

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects malformed request bodies and legacy puzzle_id payloads", async () => {
    const client = useClient();

    for (const payload of [
      { puzzle_id: 5, solution: SAMPLE_4X4_SOLUTION },
      { challenge_token: "", solution: SAMPLE_4X4_SOLUTION },
      { challenge_token: "token" },
    ]) {
      const response = await sudokuSubmit(submit(payload));
      expect(response.status).toBe(400);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "INVALID_PAYLOAD",
      );
    }

    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("rejects forged, expired, guest, and cross-user challenge tokens without calling RPC", async () => {
    const client = useClient();

    const userToken = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SAMPLE_4X4_SOLUTION,
    });
    const otherUserToken = createSudokuChallengeToken({
      userId: "user-2",
      size: 4,
      solution: SAMPLE_4X4_SOLUTION,
    });
    const guestToken = createSudokuChallengeToken({
      userId: null,
      size: 4,
      solution: SAMPLE_4X4_SOLUTION,
    });

    for (const badToken of [`${userToken}tampered`, otherUserToken, guestToken]) {
      const response = await sudokuSubmit(
        submit({ challenge_token: badToken, solution: SAMPLE_4X4_SOLUTION }),
      );
      expect(response.status).toBe(400);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "INVALID_PAYLOAD",
      );
    }

    // Expire past the 24-hour TTL.
    vi.advanceTimersByTime(SUDOKU_CHALLENGE_TOKEN_TTL_MS + 1);
    const expired = await sudokuSubmit(
      submit({ challenge_token: userToken, solution: SAMPLE_4X4_SOLUTION }),
    );
    expect(expired.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await expired.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("rejects a wrong solution or mismatched shape with SOLUTION_MISMATCH", async () => {
    const client = useClient();
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SAMPLE_4X4_SOLUTION,
    });

    const wrongGrid = [...SAMPLE_4X4_SOLUTION];
    wrongGrid[0] = 2;

    for (const wrongSolution of [
      wrongGrid,
      [
        [1, 2, 3, 4],
        [3, 4, 1, 2],
        [2, 1, 4, 3],
        [4, 3, 2, 1],
      ],
    ]) {
      const response = await sudokuSubmit(
        submit({ challenge_token: token, solution: wrongSolution }),
      );

      expect(response.status).toBe(400);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "SOLUTION_MISMATCH",
      );
    }

    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("records the solve via record_game_result with challenge_nonce when valid", async () => {
    const client = useClient();
    const generated = generateUniqueSudoku(6, 2);
    const nonce = "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de431";
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: generated.size,
      solution: generated.solution,
      nonce,
    });
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await sudokuSubmit(
      submit({ challenge_token: token, solution: generated.solution }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(SUMMARY);
    expect(client.from).not.toHaveBeenCalledWith("sudoku_puzzles");
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "sudoku",
      p_platform_day: "2026-11-27",
      p_mode: "6",
      p_payload: { challenge_nonce: nonce },
      p_score: 0,
    });
  });

  it("maps SUDOKU_ALREADY_SUBMITTED and ADAPTIVE_LOCKED from record_game_result", async () => {
    const client = useClient();
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SAMPLE_4X4_SOLUTION,
    });

    client.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "SUDOKU_ALREADY_SUBMITTED: duplicate challenge nonce" },
    });
    const replay = await sudokuSubmit(
      submit({ challenge_token: token, solution: SAMPLE_4X4_SOLUTION }),
    );
    expect(replay.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await replay.json()).error.code).toBe(
      "SUDOKU_ALREADY_SUBMITTED",
    );

    client.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "ADAPTIVE_LOCKED: 6x6 opens after 3 solved 4x4 puzzles" },
    });
    const locked = await sudokuSubmit(
      submit({ challenge_token: token, solution: SAMPLE_4X4_SOLUTION }),
    );
    expect(locked.status).toBe(403);
    expect(gameErrorResponseSchema.parse(await locked.json()).error.code).toBe(
      "ADAPTIVE_LOCKED",
    );
  });
});
