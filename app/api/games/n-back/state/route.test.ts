import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { GET as nBackState } from "@/app/api/games/n-back/state/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { nBackStateResponseSchema } from "@/lib/api/n-back";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

describe("GET /api/games/n-back/state", () => {
  it("answers guests with a typed 401 and never queries Supabase", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await nBackState();

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns fresh-account defaults when no progress or results exist", async () => {
    const client = useClient();
    client.enqueue("game_progress", { data: null, error: null });
    client.enqueue("game_results", { data: [], error: null });

    const response = await nBackState();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(nBackStateResponseSchema.parse(await response.json())).toEqual({
      unlockedLevel: 2,
      qualifyingTwoBackSessions: 0,
      sessionsRemainingToPromote: 3,
      plays: 0,
      bestScore: 0,
    });
  });

  it("counts qualifying >= 80% 2-Back sessions and remaining count toward 3-Back", async () => {
    const client = useClient();
    client.enqueue("game_progress", {
      data: { plays: 4, best_score: 86, unlocked: { level: 2 } },
      error: null,
    });
    client.enqueue("game_results", {
      data: [
        { payload: { level: 2, correct: 18, decisions: 22, accuracy: 81.82 } },
        { payload: { level: 2, correct: 15, decisions: 22, accuracy: 68.18 } },
        { payload: { level: 2, correct: 16, decisions: 20 } }, // 80% fallback compute
        { payload: { bad: true } },
      ],
      error: null,
    });

    const response = await nBackState();

    expect(response.status).toBe(200);
    expect(nBackStateResponseSchema.parse(await response.json())).toEqual({
      unlockedLevel: 2,
      qualifyingTwoBackSessions: 2,
      sessionsRemainingToPromote: 1,
      plays: 4,
      bestScore: 86,
    });
  });

  it("reports 3-Back unlocked with 0 remaining sessions once promoted", async () => {
    const client = useClient();
    client.enqueue("game_progress", {
      data: { plays: 6, best_score: 95, unlocked: { level: 3 } },
      error: null,
    });
    client.enqueue("game_results", {
      data: [
        { payload: { accuracy: 80 } },
        { payload: { accuracy: 85 } },
        { payload: { accuracy: 90 } },
      ],
      error: null,
    });

    const response = await nBackState();

    expect(response.status).toBe(200);
    expect(nBackStateResponseSchema.parse(await response.json())).toEqual({
      unlockedLevel: 3,
      qualifyingTwoBackSessions: 3,
      sessionsRemainingToPromote: 0,
      plays: 6,
      bestScore: 95,
    });
  });

  it("maps database errors to the typed 500", async () => {
    const client = useClient();
    client.enqueue("game_progress", {
      data: null,
      error: { message: "connection failed" },
    });
    client.enqueue("game_results", { data: [], error: null });

    const response = await nBackState();

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });
});
