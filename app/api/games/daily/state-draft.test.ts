import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as postDraft } from "@/app/api/games/daily/draft/route";
import { GET as getState } from "@/app/api/games/daily/state/route";
import { dailyDraftResponseSchema, dailyStateResponseSchema } from "@/lib/api/daily-state";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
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
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/games/daily/state & POST /api/games/daily/draft", () => {
  it("returns today's daily_puzzle result and stage-by-stage draft while discarding stale drafts", async () => {
    const client = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "game_results") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        payload: {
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
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  platform_day: "2026-11-30",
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
              }),
            }),
          }),
        };
      }),
    };
    mocks.createSupabaseServiceRoleClient.mockReturnValue(
      client as unknown as SupabaseClient<Database>,
    );

    const response = await getState();
    expect(response.status).toBe(200);
    const parsed = dailyStateResponseSchema.parse(await response.json());
    expect(parsed.day).toBe(TODAY);
    expect(parsed.result?.stagesPassed).toBe(6);
    expect(parsed.draft).toBeNull();
  });

  it("saves valid sequential stage drafts and rejects mismatched stage plans", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const client = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "game_results") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: null,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return { upsert };
      }),
    };
    mocks.createSupabaseServiceRoleClient.mockReturnValue(
      client as unknown as SupabaseClient<Database>,
    );

    const validResponse = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({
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
        }),
      }),
    );

    expect(validResponse.status).toBe(200);
    expect(dailyDraftResponseSchema.parse(await validResponse.json())).toEqual({
      saved: true,
    });
    expect(upsert).toHaveBeenCalledTimes(1);

    const wrongGame = PLAN[1]!.game;
    const mismatchResponse = await postDraft(
      new Request("https://madarik.example/api/games/daily/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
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
        }),
      }),
    );

    expect(mismatchResponse.status).toBe(400);
  });
});
