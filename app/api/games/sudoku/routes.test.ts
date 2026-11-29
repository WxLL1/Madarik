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

import { GET as sudokuNext } from "@/app/api/games/sudoku/next/route";
import { POST as sudokuSubmit } from "@/app/api/games/sudoku/submit/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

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

function get(path: string): Request {
  return new Request(`http://localhost${path}`);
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
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/games/sudoku/next", () => {
  it("answers guests with a typed 401", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4"));

    expect(response.status).toBe(401);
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
        { id: 1, size: 4, payload: { givens: [] } },
        { id: 2, size: 4, payload: { givens: [] } },
      ],
      error: null,
    });
    client.enqueue("game_results", {
      data: [{ payload: { puzzle_id: 1 } }],
      error: null,
    });

    const response = await sudokuNext(get("/api/games/sudoku/next?size=4"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.repeat).toBe(false);
    expect(body.puzzle).toEqual({ id: 2, size: 4, payload: { givens: [] } });
    expect(JSON.stringify(body)).not.toContain("solution");
  });

  it("flags a repeat when every approved puzzle is already solved", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: [], error: null });
    client.enqueue("sudoku_puzzles", {
      data: [{ id: 7, size: 4, payload: { givens: [] } }],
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
