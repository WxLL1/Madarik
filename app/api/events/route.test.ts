import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/events/route";
import {
  EVENT_RATE_LIMIT_MAX_REQUESTS,
  eventErrorResponseSchema,
  type EventInsert,
} from "@/lib/api/events";
import { type AnalyticsEvent } from "@/lib/api/event-schemas";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

const anonId = "123e4567-e89b-42d3-a456-426614174000";
let nextClientAddress = 1;

function getClientAddress(): string {
  const address = `198.51.100.${nextClientAddress}`;
  nextClientAddress += 1;
  return address;
}

function createRequest(body: unknown, clientAddress = getClientAddress()): Request {
  return new Request("https://madarik.example/api/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": clientAddress,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function useInsert(result: { error: { message: string } | null }) {
  const insert = vi.fn().mockResolvedValue(result);
  const client = { from: vi.fn().mockReturnValue({ insert }) };
  const typedClient = client as unknown as SupabaseClient<Database>;
  mocks.createSupabaseServiceRoleClient.mockReturnValue(typedClient);

  return { client, insert };
}

const validFirstVisit: AnalyticsEvent = {
  anonId,
  event: "first_visit",
  props: {},
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/events", () => {
  it("inserts every supported event with its validated database shape", async () => {
    const cases: readonly { input: AnalyticsEvent; expected: EventInsert }[] = [
      {
        input: validFirstVisit,
        expected: {
          anon_id: anonId,
          event: "first_visit",
          props: {},
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "daily_started",
          props: {},
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "daily_started",
          props: {},
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "daily_finished",
          props: { result: "lost", mistakes: 4, timeMs: 12_345 },
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "daily_finished",
          props: { result: "lost", mistakes: 4, timeMs: 12_345 },
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "share_clicked",
          props: {},
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "share_clicked",
          props: {},
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "first_visit",
          props: { utm_source: "share" },
        },
        expected: {
          anon_id: anonId,
          event: "first_visit",
          props: { utm_source: "share" },
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "game_started",
          props: { game: "speed_blitz", signedIn: false },
        },
        expected: {
          anon_id: anonId,
          event: "game_started",
          props: { game: "speed_blitz", signedIn: false },
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "game_finished",
          props: {
            game: "daily_puzzle",
            signedIn: true,
            result: "won",
            mistakes: 9,
            stagesPassed: 6,
            timeMs: 245_000,
          },
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "game_finished",
          props: {
            game: "daily_puzzle",
            signedIn: true,
            result: "won",
            mistakes: 9,
            stagesPassed: 6,
            timeMs: 245_000,
          },
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "daily_stage_completed",
          props: {
            stageIndex: 3,
            game: "logic_grid",
            difficulty: "easy",
            passed: true,
            mistakes: 1,
            timeMs: 32_000,
            signedIn: true,
          },
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "daily_stage_completed",
          props: {
            stageIndex: 3,
            game: "logic_grid",
            difficulty: "easy",
            passed: true,
            mistakes: 1,
            timeMs: 32_000,
            signedIn: true,
          },
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "daily_stage_skipped",
          props: {
            stageIndex: 2,
            game: "sudoku",
            difficulty: "medium",
            mistakes: 0,
            timeMs: 14_000,
            signedIn: false,
          },
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "daily_stage_skipped",
          props: {
            stageIndex: 2,
            game: "sudoku",
            difficulty: "medium",
            mistakes: 0,
            timeMs: 14_000,
            signedIn: false,
          },
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "daily_challenge_viewed",
          props: { surface: "profile", status: "pending", signedIn: true },
          puzzleDate: "2026-01-01",
        },
        expected: {
          anon_id: anonId,
          event: "daily_challenge_viewed",
          props: { surface: "profile", status: "pending", signedIn: true },
          puzzle_date: "2026-01-01",
        },
      },
      {
        input: {
          anonId,
          event: "share_clicked",
          props: { game: "sudoku" },
        },
        expected: {
          anon_id: anonId,
          event: "share_clicked",
          props: { game: "sudoku" },
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "auth_cta_clicked",
          props: {
            surface: "result_guest_prompt",
            action: "claim_and_signin",
            game: "word_connections",
          },
        },
        expected: {
          anon_id: anonId,
          event: "auth_cta_clicked",
          props: {
            surface: "result_guest_prompt",
            action: "claim_and_signin",
            game: "word_connections",
          },
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "pwa_install_action",
          props: { action: "dismissed", platform: "chromium" },
        },
        expected: {
          anon_id: anonId,
          event: "pwa_install_action",
          props: { action: "dismissed", platform: "chromium" },
          puzzle_date: null,
        },
      },
      {
        input: {
          anonId,
          event: "matrix_played",
          props: { level: 7 },
        },
        expected: {
          anon_id: anonId,
          event: "matrix_played",
          props: { level: 7 },
          puzzle_date: null,
        },
      },
    ];
    const { client, insert } = useInsert({ error: null });

    for (const testCase of cases) {
      const response = await POST(createRequest(testCase.input));

      expect(response.status).toBe(204);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.text()).toBe("");
    }

    expect(client.from).toHaveBeenCalledTimes(cases.length);
    expect(client.from).toHaveBeenCalledWith("events");
    expect(insert.mock.calls).toEqual(cases.map(({ expected }) => [expected]));
  });

  it.each([
    { name: "malformed JSON", body: "{" },
    { name: "a null body", body: null },
    {
      name: "an unknown event",
      body: { ...validFirstVisit, event: "unknown" },
    },
    {
      name: "an extra top-level property",
      body: { ...validFirstVisit, extra: true },
    },
    {
      name: "an extra event property",
      body: { ...validFirstVisit, props: { extra: true } },
    },
    {
      name: "an invalid anonymous ID",
      body: { ...validFirstVisit, anonId: "not-a-uuid" },
    },
    {
      name: "a forbidden puzzle date",
      body: { ...validFirstVisit, puzzleDate: "2026-01-01" },
    },
    {
      name: "a missing daily puzzle date",
      body: { anonId, event: "daily_started", props: {} },
    },
    {
      name: "an impossible puzzle date",
      body: {
        anonId,
        event: "daily_started",
        props: {},
        puzzleDate: "2026-02-30",
      },
    },
    {
      name: "an unknown daily result",
      body: {
        anonId,
        event: "daily_finished",
        props: { result: "completed", mistakes: 0, timeMs: 100 },
        puzzleDate: "2026-01-01",
      },
    },
    {
      name: "too many mistakes",
      body: {
        anonId,
        event: "daily_finished",
        props: { result: "lost", mistakes: 5, timeMs: 100 },
        puzzleDate: "2026-01-01",
      },
    },
    {
      name: "negative elapsed time",
      body: {
        anonId,
        event: "daily_finished",
        props: { result: "won", mistakes: 0, timeMs: -1 },
        puzzleDate: "2026-01-01",
      },
    },
    {
      name: "a non-positive matrix level",
      body: { anonId, event: "matrix_played", props: { level: 0 } },
    },
    {
      name: "PII or invalid utm_source on first_visit",
      body: {
        anonId,
        event: "first_visit",
        props: { utm_source: "user@example.com" },
      },
    },
    {
      name: "extra PII field on game_finished",
      body: {
        anonId,
        event: "game_finished",
        props: {
          game: "sudoku",
          signedIn: true,
          result: "won",
          email: "hidden@example.com",
        },
      },
    },
    {
      name: "unknown game in share_clicked",
      body: {
        anonId,
        event: "share_clicked",
        props: { game: "unknown_game" },
      },
    },
  ])("rejects $name without accessing Supabase", async ({ body }) => {
    const response = await POST(createRequest(body));

    expect(response.status).toBe(400);
    expect(eventErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_EVENT",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("maps Supabase insertion failures to a typed no-store response", async () => {
    const { insert } = useInsert({ error: { message: "private database details" } });

    const response = await POST(createRequest(validFirstVisit));

    expect(response.status).toBe(502);
    expect(eventErrorResponseSchema.parse(await response.json())).toEqual({
      error: {
        code: "EVENT_UNAVAILABLE",
        message: "تعذر تسجيل الحدث. حاول مرة أخرى لاحقًا.",
      },
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(insert).toHaveBeenCalledOnce();
  });

  it("hides unexpected configuration failures behind a typed no-store response", async () => {
    mocks.createSupabaseServiceRoleClient.mockImplementation(() => {
      throw new Error("secret configuration details");
    });

    const response = await POST(createRequest(validFirstVisit));

    expect(response.status).toBe(500);
    expect(eventErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rate-limits an IP before the next database insert", async () => {
    const clientAddress = getClientAddress();
    const { insert } = useInsert({ error: null });

    for (let count = 0; count < EVENT_RATE_LIMIT_MAX_REQUESTS; count += 1) {
      const response = await POST(createRequest(validFirstVisit, clientAddress));
      expect(response.status).toBe(204);
    }

    const limitedResponse = await POST(createRequest(validFirstVisit, clientAddress));

    expect(limitedResponse.status).toBe(429);
    expect(
      eventErrorResponseSchema.parse(await limitedResponse.json()).error.code,
    ).toBe("RATE_LIMITED");
    expect(limitedResponse.headers.get("Retry-After")).toBe("60");
    expect(limitedResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(insert).toHaveBeenCalledTimes(EVENT_RATE_LIMIT_MAX_REQUESTS);

    const otherClientResponse = await POST(createRequest(validFirstVisit));
    expect(otherClientResponse.status).toBe(204);
  });

  it("counts malformed requests against the IP limit", async () => {
    const clientAddress = getClientAddress();

    for (let count = 0; count < EVENT_RATE_LIMIT_MAX_REQUESTS; count += 1) {
      const response = await POST(createRequest("{", clientAddress));
      expect(response.status).toBe(400);
    }

    const response = await POST(createRequest(validFirstVisit, clientAddress));

    expect(response.status).toBe(429);
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });
});
