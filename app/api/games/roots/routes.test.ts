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

vi.mock("@/lib/api/game-signing-secret", () => ({
  getGameSigningSecret: () => "roots-test-signing-secret-0123456789abcdef",
}));

import { GET as getRootsNext } from "@/app/api/games/roots/next/route";
import { POST as submitRoots } from "@/app/api/games/roots/submit/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { rootsNextResponseSchema } from "@/lib/api/roots";
import { ROOTS_BANK } from "@/lib/game/roots-bank";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

const SAMPLE_SUMMARY = {
  result_id: 901,
  base_xp: 100,
  xp_awarded: 100,
  total_xp: 600,
  streak: { current: 2, best: 4 },
  new_milestones: [],
  challenge_credited: false,
  new_achievements: [],
  freezes_available: 0,
  freeze_used: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue({ user: { id: "user-roots-1" } });
  mocks.requireUser.mockResolvedValue({ user: { id: "user-roots-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/api/games/roots routes", () => {
  it("issues 3 stages without session_token for guests and with signed token for signed-in users", async () => {
    mocks.getSession.mockResolvedValueOnce(null);
    const guestRes = await getRootsNext(
      new Request("http://localhost/api/games/roots/next", {
        headers: { "x-forwarded-for": "198.51.100.7" },
      }),
    );
    expect(guestRes.status).toBe(200);
    const guestBody = rootsNextResponseSchema.parse(await guestRes.json());
    expect(guestBody.session_token).toBeNull();
    expect(guestBody.stages.map((stage) => stage.difficulty)).toEqual([1, 2, 3]);

    const userRes = await getRootsNext(
      new Request("http://localhost/api/games/roots/next"),
    );
    expect(userRes.status).toBe(200);
    const userBody = rootsNextResponseSchema.parse(await userRes.json());
    expect(typeof userBody.session_token).toBe("string");
  });

  it("guards POST /api/games/roots/submit against guests and tampered picks", async () => {
    const nextRes = await getRootsNext(
      new Request("http://localhost/api/games/roots/next"),
    );
    const issued = rootsNextResponseSchema.parse(await nextRes.json());

    mocks.requireUser.mockRejectedValueOnce(new mocks.UnauthorizedError());
    const unauth = await submitRoots(
      new Request("http://localhost/api/games/roots/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          session_token: issued.session_token,
          stages: issued.stages.map((s) => ({
            puzzleId: s.id,
            picks: s.derivatives.map((d) => d.word),
          })),
        }),
      }),
    );
    expect(unauth.status).toBe(401);

    vi.advanceTimersByTime(6_000);

    // Tamper: submit distractor words claiming a win -> fails verifyRootsSubmission -> 400 SOLUTION_MISMATCH.
    const db = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(db.client);
    const tampered = await submitRoots(
      new Request("http://localhost/api/games/roots/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          session_token: issued.session_token,
          stages: [
            {
              puzzleId: issued.stages[0]!.id,
              picks: [issued.stages[0]!.distractors[0]!.word],
            },
          ],
        }),
      }),
    );
    expect(tampered.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tampered.json()).error.code).toBe(
      "SOLUTION_MISMATCH",
    );
  });

  it("verifies authentic picks server-side, claims nonce, and records XP cleanly", async () => {
    const nextRes = await getRootsNext(
      new Request("http://localhost/api/games/roots/next"),
    );
    const issued = rootsNextResponseSchema.parse(await nextRes.json());

    vi.advanceTimersByTime(10_000);

    const db = createSupabaseClientMock();
    db.rpc.mockResolvedValueOnce({ data: SAMPLE_SUMMARY, error: null });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(db.client);

    const stagesPayload = issued.stages.map((stage) => {
      const bankEntry = ROOTS_BANK.find((item) => item.id === stage.id)!;
      return {
        puzzleId: stage.id,
        picks: bankEntry.derivatives.map((item) => item.word),
      };
    });

    const submitRes = await submitRoots(
      new Request("http://localhost/api/games/roots/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          session_token: issued.session_token,
          stages: stagesPayload,
          elapsed_ms: 42_000,
        }),
      }),
    );

    expect(submitRes.status).toBe(200);
    expect(await submitRes.json()).toEqual(SAMPLE_SUMMARY);
    expect(db.rpc).toHaveBeenNthCalledWith(
      1,
      "record_game_result",
      expect.objectContaining({
        p_user: "user-roots-1",
        p_game: "roots",
        p_mode: null,
        p_score: 15,
        p_payload: expect.objectContaining({
          outcome: "win",
          stages_passed: 3,
          correct_derivations: 15,
          mistakes: 0,
        }),
      }),
    );

    // Replaying the same session_token is rejected.
    const replayRes = await submitRoots(
      new Request("http://localhost/api/games/roots/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          session_token: issued.session_token,
          stages: stagesPayload,
        }),
      }),
    );
    expect(replayRes.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await replayRes.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });
});
