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
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SAMPLE_4X4_GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];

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
  mocks.connection.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/games/sudoku/next", () => {
  it("serves approved 4×4 puzzles to guests without solutions", async () => {
    mocks.getSession.mockResolvedValue(null);
    const client = useClient();
    client.enqueue("sudoku_puzzles", {
      data: [{ id: 12, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } }],
      error: null,
    });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4", guestIp()));

    expect(response.status).toBe(200);
    const body = sudokuNextResponseSchema.parse(await response.json());
    expect(body).toEqual({
      puzzle: { id: 12, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } },
      repeat: false,
      unlocks: {
        unlocked: { "4": true, "6": false, "9": false },
        solves: { "4": 0, "6": 0, "9": 0 },
        remainingToNext: 3,
      },
    });
    expect(JSON.stringify(body)).not.toContain("solution");
  });

  it("locks 6×6 and 9×9 for guests with remainingToNext = 3", async () => {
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

  it("rate-limits excessive guest puzzle fetches by IP", async () => {
    mocks.getSession.mockResolvedValue(null);
    const ip = guestIp();
    const client = useClient();

    for (let count = 0; count < SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS; count += 1) {
      client.enqueue("sudoku_puzzles", {
        data: [{ id: 12, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } }],
        error: null,
      });
      const ok = await sudokuNext(get("/api/games/sudoku/next?size=4", ip));
      expect(ok.status).toBe(200);
    }

    const limited = await sudokuNext(get("/api/games/sudoku/next?size=4", ip));
    expect(limited.status).toBe(429);
    expect(gameErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });

  it("rejects a size outside 4/6/9 before touching the database", async () => {
    const response = await sudokuNext(get("/api/games/sudoku/next?size=5"));

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("locks 6×6 until three 4×4 puzzles are solved", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [{ mode: "4" }], error: null });
    client.enqueue("sudoku_puzzles", { data: [], error: null });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=6"));

    expect(response.status).toBe(403);
    const body = gameErrorResponseSchema.parse(await response.json());
    expect(body.error.code).toBe("ADAPTIVE_LOCKED");
    expect(body.error.details).toEqual({ remainingToNext: 2 });
  });

  it("serves an unsolved approved puzzle without its solution", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [{ mode: "4" }], error: null });
    client.enqueue("sudoku_puzzles", {
      data: [
        { id: 1, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } },
        { id: 2, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } },
      ],
      error: null,
    });
    client.enqueue("game_results", {
      data: [{ payload: { puzzle_id: 1 } }],
      error: null,
    });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4"));

    expect(response.status).toBe(200);
    const body = sudokuNextResponseSchema.parse(await response.json());
    expect(body.repeat).toBe(false);
    expect(body.puzzle).toEqual({
      id: 2,
      size: 4,
      payload: { givens: SAMPLE_4X4_GIVENS },
    });
    expect(body.unlocks).toEqual({
      unlocked: { "4": true, "6": false, "9": false },
      solves: { "4": 1, "6": 0, "9": 0 },
      remainingToNext: 2,
    });
    expect(JSON.stringify(body)).not.toContain("solution");
  });

  it("flags a repeat when every approved puzzle is already solved", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [], error: null });
    client.enqueue("sudoku_puzzles", {
      data: [{ id: 7, size: 4, payload: { givens: SAMPLE_4X4_GIVENS } }],
      error: null,
    });
    client.enqueue("game_results", {
      data: [{ payload: { puzzle_id: 7 } }],
      error: null,
    });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4"));

    expect(response.status).toBe(200);
    expect((await response.json()).repeat).toBe(true);
  });

  it("reports an exhausted bank honestly", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [], error: null });
    client.enqueue("sudoku_puzzles", { data: [], error: null });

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
      submit({ puzzle_id: 5, solution: SAMPLE_4X4_GIVENS }),
    );

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });
  it("rejects a grid that differs from the stored solution without a reward", async () => {
    const client = useClient();
    client.enqueue("sudoku_puzzles", {
      data: {
        size: 4,
        solution: [
          [1, 2, 3, 4],
          [3, 4, 1, 2],
          [2, 1, 4, 3],
          [4, 3, 2, 1],
        ],
      },
      error: null,
    });

    const response = await sudokuSubmit(
      submit({
        puzzle_id: 5,
        solution: [
          [1, 2, 3, 4],
          [3, 4, 1, 2],
          [2, 1, 4, 3],
          [4, 3, 2, 2],
        ],
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "SOLUTION_MISMATCH",
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("records the solve when the grid equals the stored solution", async () => {
    const client = useClient();
    client.enqueue("sudoku_puzzles", {
      data: {
        size: 6,
        solution: [
          [1, 2],
          [2, 1],
        ],
      },
      error: null,
    });
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await sudokuSubmit(
      submit({
        puzzle_id: 9,
        solution: [
          [1, 2],
          [2, 1],
        ],
      }),
    );

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "sudoku",
      p_platform_day: "2026-11-27",
      p_mode: "6",
      p_payload: { puzzle_id: 9 },
      p_score: 0,
    });
  });

  it("rejects an unknown puzzle id", async () => {
    const client = useClient();
    client.enqueue("sudoku_puzzles", { data: null, error: null });

    const response = await sudokuSubmit(submit({ puzzle_id: 404, solution: [[1]] }));

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_RESULT",
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("maps a database read failure to PUZZLE_UNAVAILABLE", async () => {
    const client = useClient();
    client.enqueue("sudoku_puzzles", {
      data: null,
      error: { message: "database unavailable" },
    });

    const response = await sudokuSubmit(submit({ puzzle_id: 5, solution: [[1]] }));

    expect(response.status).toBe(502);
  });
});
