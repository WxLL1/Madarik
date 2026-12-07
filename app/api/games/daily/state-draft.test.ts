import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as postDraft } from "@/app/api/games/daily/draft/route";
import { GET as getState } from "@/app/api/games/daily/state/route";
import {
  dailyDraftResponseSchema,
  dailyStateResponseSchema,
} from "@/lib/api/daily-state";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  clearSessionNoncesForTests,
  createGameSessionToken,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    createSupabaseServiceRoleClient: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

const TODAY = "2026-12-01";
const PLAN = buildDailyStagePlan(TODAY);

beforeEach(() => {
  vi.resetAllMocks();
  stubValidServerEnv();
  clearDistributedRateLimitFallbacksForTests();
  clearSessionNoncesForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/games/daily/state & POST /api/games/daily/draft", () => {
  it("returns today's daily_puzzle result and stage-by-stage draft while discarding stale drafts", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        result_payload: {
          outcome: "win",
          stages_passed: 6,
          total_mistakes: 1,
          elapsed_ms: 145_000,
          stages: PLAN.map((slot, index) => ({
            stageIndex: slot.stageIndex,
            game: slot.game,
            difficulty: slot.difficulty,
            passed: true,
            mistakes: index === 0 ? 1 : 0,
            timeMs: 24_000,
          })),
        },
        draft_day: "2026-11-30",
        draft: {
          currentStageIndex: 1,
          completedStages: [
            {
              stageIndex: 0,
              game: PLAN[0]!.game,
              difficulty: PLAN[0]!.difficulty,
              passed: true,
              mistakes: 0,
              timeMs: 10_000,
            },
          ],
        },
      },
      error: null,
    });
    const client = { rpc };
    mocks.createSupabaseServiceRoleClient.mockReturnValue(
      client as unknown as SupabaseClient<Database>,
    );

    const response = await getState();
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("get_daily_state", {
      p_user: "user-1",
      p_today: TODAY,
    });
    const parsed = dailyStateResponseSchema.parse(await response.json());
    expect(parsed.day).toBe(TODAY);
    expect(parsed.result?.stagesPassed).toBe(6);
    expect(parsed.draft).toBeNull();
  });

  it("saves valid sequential stage drafts via upsert_daily_draft and rejects mismatched stage plans", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { saved: true }, error: null });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const validSessionToken = createGameSessionToken({
      userId: "user-1",
      game: "daily_puzzle",
      day: TODAY,
      draftCount: 0,
      nowMs: Date.now() - 60_000,
    });

    const completedStages = [
      {
        stageIndex: 0,
        game: PLAN[0]!.game,
        difficulty: PLAN[0]!.difficulty,
        passed: true,
        mistakes: 0,
        timeMs: 9_000,
      },
    ];

    const validResponse = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.10",
        },
        body: JSON.stringify({
          currentStageIndex: 1,
          completedStages,
          session_token: validSessionToken,
        }),
      }),
    );

    expect(validResponse.status).toBe(200);
    expect(dailyDraftResponseSchema.parse(await validResponse.json())).toEqual({
      saved: true,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("upsert_daily_draft", {
      p_user: "user-1",
      p_platform_day: TODAY,
      p_draft: {
        currentStageIndex: 1,
        completedStages,
      },
    });

    const wrongGame = PLAN[1]!.game;
    const mismatchResponse = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.11",
        },
        body: JSON.stringify({
          currentStageIndex: 1,
          completedStages: [
            {
              stageIndex: 0,
              game: wrongGame,
              difficulty: PLAN[0]!.difficulty,
              passed: true,
              mistakes: 0,
              timeMs: 9_000,
            },
          ],
          session_token: validSessionToken,
        }),
      }),
    );

    expect(mismatchResponse.status).toBe(400);
  });

  it("issues a daily session_token from GET state when uncompleted and enforces stage timings on draft", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        result_payload: null,
        draft_day: null,
        draft: null,
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const stateRes = await getState();
    expect(stateRes.status).toBe(200);
    const parsedState = dailyStateResponseSchema.parse(await stateRes.json());
    expect(typeof parsedState.session_token).toBe("string");
    expect(
      verifyGameSessionToken(parsedState.session_token!, {
        expectedUserId: "user-1",
        expectedGame: "daily_puzzle",
        expectedDay: TODAY,
      }),
    ).not.toBeNull();

    // Immediately posting an N-Back-including multi-stage draft with that fresh token fails timing checks.
    const tooFastDraft = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentStageIndex: 5,
          completedStages: PLAN.slice(0, 5).map((slot) => ({
            stageIndex: slot.stageIndex,
            game: slot.game,
            difficulty: slot.difficulty,
            passed: true,
            mistakes: 0,
            timeMs: 10_000,
          })),
          session_token: parsedState.session_token,
        }),
      }),
    );
    expect(tooFastDraft.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tooFastDraft.json()).error.code).toBe(
      "INVALID_RESULT",
    );
  });

  it("maps DAILY_RESULT_EXISTS and stage regression errors from upsert_daily_draft", async () => {
    const validSessionToken = createGameSessionToken({
      userId: "user-1",
      game: "daily_puzzle",
      day: TODAY,
      draftCount: 0,
      nowMs: Date.now() - 60_000,
    });

    const body = JSON.stringify({
      currentStageIndex: 1,
      completedStages: [
        {
          stageIndex: 0,
          game: PLAN[0]!.game,
          difficulty: PLAN[0]!.difficulty,
          passed: true,
          mistakes: 0,
          timeMs: 9_000,
        },
      ],
      session_token: validSessionToken,
    });

    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: {
          message: "DAILY_RESULT_EXISTS: the daily puzzle already has a result",
        },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "INVALID_PAYLOAD: draft stage index cannot regress" },
      });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const alreadyFinished = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.12",
        },
        body,
      }),
    );
    expect(alreadyFinished.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await alreadyFinished.json()).error.code).toBe(
      "DAILY_RESULT_EXISTS",
    );

    const regressed = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.13",
        },
        body,
      }),
    );
    expect(regressed.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await regressed.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });
});
