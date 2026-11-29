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

import { GET as dailyState } from "@/app/api/games/daily/state/route";
import { POST as dailyDraft } from "@/app/api/games/daily/draft/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { dailyStateResponseSchema } from "@/lib/api/daily-state";
import {
  createSupabaseClientMock,
  type QueryResult,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const TODAY = "2026-11-27";
const USER_ID = "user-1";

const WIN_GUESSES = [
  [1, 1, 1, 1],
  [2, 2, 2, 2],
  [3, 3, 3, 3],
  [4, 4, 4, 4],
];

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function post(body: unknown): Request {
  return new Request("http://localhost/api/games/daily/draft", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: USER_ID } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/games/daily/state", () => {
  it("answers guests with a typed 401 and never issues a read", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await dailyState();

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns today's stored result and draft, validated and no-store", async () => {
    const client = useClient();
    const resultRow: QueryResult = {
      data: {
        payload: {
          outcome: "win",
          mistakes: 1,
          elapsed_ms: 65_000,
          guesses: [...WIN_GUESSES, [1, 1, 1, 2]],
        },
      },
      error: null,
    };
    const draftRow: QueryResult = {
      data: { platform_day: TODAY, draft: { mistakes: 0, guesses: [] } },
      error: null,
    };
    client.enqueue("game_results", resultRow);
    client.enqueue("daily_drafts", draftRow);

    const response = await dailyState();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(dailyStateResponseSchema.parse(await response.json())).toEqual({
      day: TODAY,
      result: {
        outcome: "win",
        mistakes: 1,
        elapsedMs: 65_000,
        guesses: [...WIN_GUESSES, [1, 1, 1, 2]],
      },
      draft: { mistakes: 0, guesses: [] },
    });
  });

  it("discards a draft belonging to a stale day", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: null, error: null });
    client.enqueue("daily_drafts", {
      data: {
        platform_day: "2026-11-26",
        draft: { mistakes: 3, guesses: [[2, 2, 2, 2]] },
      },
      error: null,
    });

    const response = await dailyState();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      day: TODAY,
      result: null,
      draft: null,
    });
  });

  it("answers a fresh day with honest nulls", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: null, error: null });
    client.enqueue("daily_drafts", { data: null, error: null });

    const response = await dailyState();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      day: TODAY,
      result: null,
      draft: null,
    });
  });

  it("treats a stored payload the contract cannot read as a server fault", async () => {
    const client = useClient();
    client.enqueue("game_results", {
      data: { payload: { outcome: "banana" } },
      error: null,
    });
    client.enqueue("daily_drafts", { data: null, error: null });

    const response = await dailyState();

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });

  it("answers a database failure with a typed 500", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: null, error: { message: "boom" } });
    client.enqueue("daily_drafts", { data: null, error: null });

    const response = await dailyState();

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
  });
});

describe("POST /api/games/daily/draft", () => {
  const draft = { mistakes: 1, guesses: [[1, 1, 1, 2]] };

  it("answers guests with a typed 401 and never writes", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await dailyDraft(post(draft));

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("upserts the validated draft for the server's own Riyadh day", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: null, error: null });
    const draftQuery = client.enqueue("daily_drafts", {
      data: null,
      error: null,
    });

    const response = await dailyDraft(post(draft));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: true });
    expect(draftQuery.upsert).toHaveBeenCalledWith(
      {
        user_id: USER_ID,
        platform_day: TODAY,
        draft,
        updated_at: new Date("2026-11-27T12:00:00.000Z").toISOString(),
      },
      { onConflict: "user_id" },
    );
  });

  it("refuses a draft write once today's result exists", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: { id: 7 }, error: null });

    const response = await dailyDraft(post(draft));

    expect(response.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_RESULT_EXISTS",
    );
  });

  it("rejects an internally inconsistent draft before any write", async () => {
    useClient();

    const response = await dailyDraft(
      post({
        mistakes: 3,
        guesses: [
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
        ],
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });

  it("rejects a draft that already holds a terminal state", async () => {
    useClient();

    const response = await dailyDraft(
      post({
        mistakes: 0,
        guesses: [...WIN_GUESSES],
      }),
    );

    expect(response.status).toBe(400);
  });

  it("answers a database failure with a typed 500", async () => {
    const client = useClient();
    client.enqueue("game_results", { data: null, error: { message: "boom" } });
    client.enqueue("daily_drafts", { data: null, error: null });

    const response = await dailyDraft(post(draft));

    expect(response.status).toBe(500);
  });
});
