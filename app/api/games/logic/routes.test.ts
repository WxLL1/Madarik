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

import { GET as logicNext } from "@/app/api/games/logic/next/route";
import { POST as logicSubmit } from "@/app/api/games/logic/submit/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SUMMARY = {
  result_id: 4,
  base_xp: 90,
  xp_awarded: 90,
  total_xp: 90,
  streak: { current: 1, best: 1 },
  new_milestones: [],
  challenge_credited: false,
  new_achievements: ["first_result"],
};

function get(path: string): Request {
  return new Request(`http://localhost${path}`);
}

function submit(body: unknown): Request {
  return new Request("http://localhost/api/games/logic/submit", {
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

describe("GET /api/games/logic/next", () => {
  it("answers guests with a typed 401", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await logicNext(get("/api/games/logic/next"));

    expect(response.status).toBe(401);
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects an unsupported size", async () => {
    const response = await logicNext(get("/api/games/logic/next?size=5"));

    expect(response.status).toBe(400);
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("serves an unsolved approved puzzle without its solution", async () => {
    const client = useClient();
    client.enqueue("logic_puzzles", {
      data: [
        { id: 1, size: 3, payload: { clues: [] } },
        { id: 2, size: 4, payload: { clues: [] } },
      ],
      error: null,
    });
    client.enqueue("game_results", {
      data: [{ payload: { puzzle_id: 1 } }],
      error: null,
    });

    const response = await logicNext(get("/api/games/logic/next"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.repeat).toBe(false);
    expect(body.puzzle).toEqual({ id: 2, size: 4, payload: { clues: [] } });
    expect(JSON.stringify(body)).not.toContain("solution");
  });

  it("reports an exhausted bank honestly", async () => {
    const client = useClient();
    client.enqueue("logic_puzzles", { data: [], error: null });

    const response = await logicNext(get("/api/games/logic/next?size=3"));

    expect(response.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
  });
});

describe("POST /api/games/logic/submit", () => {
  it("rejects a mapping that differs from the stored solution", async () => {
    const client = useClient();
    client.enqueue("logic_puzzles", {
      data: { size: 3, solution: { علي: "أحمر", سارة: "أزرق" } },
      error: null,
    });

    const response = await logicSubmit(
      submit({
        puzzle_id: 2,
        mapping: { علي: "أزرق", سارة: "أحمر" },
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "SOLUTION_MISMATCH",
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("records the solve when the mapping equals the stored solution", async () => {
    const client = useClient();
    client.enqueue("logic_puzzles", {
      data: { size: 3, solution: { علي: "أحمر", سارة: "أزرق" } },
      error: null,
    });
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await logicSubmit(
      submit({
        puzzle_id: 2,
        mapping: { سارة: "أزرق", علي: "أحمر" },
      }),
    );

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "logic_grid",
      p_platform_day: "2026-11-27",
      p_mode: "3",
      p_payload: { puzzle_id: 2 },
      p_score: 0,
    });
  });
});
