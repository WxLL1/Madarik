import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as postFinish } from "@/app/api/games/word-connections/finish/route";
import { GET as getNext } from "@/app/api/games/word-connections/next/route";
import { wordConnectionsNextResponseSchema } from "@/lib/api/word-connections";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    createSupabaseReadClient: vi.fn(),
    createSupabaseServiceRoleClient: vi.fn(),
    getSession: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: mocks.getSession,
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

const BANK_ID = "11111111-1111-4111-8111-111111111111";
const PAST_DAILY_ID = "22222222-2222-4222-8222-222222222222";
const TODAY_DAILY_ID = "33333333-3333-4333-8333-333333333333";
const FUTURE_DAILY_ID = "44444444-4444-4444-8444-444444444444";

const PUZZLE_ROWS = [
  { id: BANK_ID, payload: createTestPuzzle(), usage: "bank", publish_date: null },
  {
    id: PAST_DAILY_ID,
    payload: createTestPuzzle(),
    usage: "daily",
    publish_date: "2026-11-30",
  },
  {
    id: TODAY_DAILY_ID,
    payload: createTestPuzzle(),
    usage: "daily",
    publish_date: "2026-12-01",
  },
  {
    id: FUTURE_DAILY_ID,
    payload: createTestPuzzle(),
    usage: "daily",
    publish_date: "2026-12-02",
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/api/games/word-connections routes", () => {
  it("never leaks today's or future scheduled daily puzzles and tracks signed-in solved preference", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });

    const readClient = {
      from: vi.fn().mockReturnValue({
        select: () => ({
          eq: () => ({
            eq: vi.fn().mockResolvedValue({ data: PUZZLE_ROWS, error: null }),
          }),
        }),
      }),
    };
    const serviceClient = {
      from: vi.fn().mockReturnValue({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: vi.fn().mockResolvedValue({
                data: [{ payload: { puzzle_id: PAST_DAILY_ID } }],
                error: null,
              }),
            }),
          }),
        }),
      }),
    };
    mocks.createSupabaseReadClient.mockReturnValue(
      readClient as unknown as SupabaseClient<Database>,
    );
    mocks.createSupabaseServiceRoleClient.mockReturnValue(
      serviceClient as unknown as SupabaseClient<Database>,
    );

    const response = await getNext(
      new Request("https://madarik.example/api/games/word-connections/next"),
    );

    expect(response.status).toBe(200);
    const parsed = wordConnectionsNextResponseSchema.parse(await response.json());
    expect(parsed.puzzle.id).toBe(BANK_ID);
    expect(parsed.repeat).toBe(false);
    expect(parsed.solvedCount).toBe(1);
    expect(parsed.totalCount).toBe(2);
  });

  it("records standalone word_connections results via record_game_result", async () => {
    mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });

    const rpc = vi.fn().mockResolvedValue({
      data: {
        result_id: 99,
        base_xp: 100,
        xp_awarded: 100,
        total_xp: 200,
        streak: { current: 1, best: 1 },
        new_milestones: [],
        challenge_credited: false,
        new_achievements: [],
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue({
      rpc,
    } as unknown as SupabaseClient<Database>);

    const response = await postFinish(
      new Request("https://madarik.example/api/games/word-connections/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puzzle_id: BANK_ID,
          outcome: "win",
          mistakes: 0,
          guesses: [
            [1, 1, 1, 1],
            [2, 2, 2, 2],
            [3, 3, 3, 3],
            [4, 4, 4, 4],
          ],
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "word_connections",
      p_platform_day: "2026-12-01",
      p_mode: null,
      p_payload: {
        puzzle_id: BANK_ID,
        outcome: "win",
        mistakes: 0,
        guesses: [
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
      },
      p_score: 0,
    });
  });
});
