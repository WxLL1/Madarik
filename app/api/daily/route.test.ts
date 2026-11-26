import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/daily/route";
import { dailyErrorResponseSchema } from "@/lib/api/daily";
import type { ServerEnv } from "@/lib/env.server";
import { dailyPayloadSchema } from "@/lib/game/schemas";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  getServerEnv: vi.fn(),
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/env.server", () => ({
  getServerEnv: mocks.getServerEnv,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

const environment: ServerEnv = {
  SUPABASE_URL: "https://db.madarik.supabase.co",
  SUPABASE_ANON_KEY: "a".repeat(24),
  SUPABASE_SERVICE_ROLE_KEY: "b".repeat(24),
  MADARIK_LAUNCH_DATE: "2026-01-01",
};

type DailyRow = {
  payload: unknown;
  publish_date: string;
};

type QueryResult = {
  data: DailyRow | null;
  error: { message: string } | null;
};

function createSuccessfulResult(publishDate: string): QueryResult {
  return {
    data: { payload: createTestPuzzle(), publish_date: publishDate },
    error: null,
  };
}

function createQuery(result: QueryResult) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);

  const client = { from: vi.fn().mockReturnValue(query) };
  const typedClient = client as unknown as SupabaseClient<Database>;

  return { client, query, typedClient };
}

function useQuery(result: QueryResult) {
  const query = createQuery(result);
  mocks.createSupabaseReadClient.mockReturnValue(query.typedClient);
  return query;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  mocks.connection.mockResolvedValue(undefined);
  mocks.getServerEnv.mockReturnValue(environment);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/daily", () => {
  it("returns the approved puzzle for the exact Riyadh date", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    const { client, query } = useQuery(createSuccessfulResult("2026-01-01"));

    const response = await GET();

    expect(response.status).toBe(200);
    expect(dailyPayloadSchema.parse(await response.json())).toEqual({
      number: 1,
      payload: createTestPuzzle(),
    });
    expect(client.from).toHaveBeenCalledWith("puzzles");
    expect(query.select).toHaveBeenCalledWith("payload, publish_date");
    expect(query.eq.mock.calls).toEqual([
      ["type", "word_connections"],
      ["status", "approved"],
      ["publish_date", "2026-01-01"],
    ]);
    expect(query.maybeSingle).toHaveBeenCalledOnce();
  });

  it("caches a successful response only until the next Riyadh midnight", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    useQuery(createSuccessfulResult("2026-01-01"));

    const response = await GET();

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=32400, s-maxage=32400, must-revalidate",
    );
    expect(response.headers.get("Expires")).toBe("Thu, 01 Jan 2026 21:00:00 GMT");
  });

  it("rolls the date and puzzle number at Riyadh midnight", async () => {
    vi.setSystemTime(new Date("2026-01-01T21:00:00.000Z"));
    const { query } = useQuery(createSuccessfulResult("2026-01-02"));

    const response = await GET();

    expect(dailyPayloadSchema.parse(await response.json()).number).toBe(2);
    expect(query.eq).toHaveBeenCalledWith("publish_date", "2026-01-02");
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=86400, s-maxage=86400, must-revalidate",
    );
  });

  it("never extends the cache lifetime past a midnight boundary", async () => {
    vi.setSystemTime(new Date("2026-01-01T20:59:59.500Z"));
    useQuery(createSuccessfulResult("2026-01-01"));

    const response = await GET();

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, s-maxage=0, must-revalidate",
    );
    expect(response.headers.get("Expires")).toBe("Thu, 01 Jan 2026 21:00:00 GMT");
  });

  it("retries once with the new date if a database read crosses midnight", async () => {
    vi.setSystemTime(new Date("2026-01-01T20:59:59.900Z"));
    const first = createQuery(createSuccessfulResult("2026-01-01"));
    const second = createQuery(createSuccessfulResult("2026-01-02"));
    first.query.maybeSingle.mockImplementation(async () => {
      vi.setSystemTime(new Date("2026-01-01T21:00:00.000Z"));
      return createSuccessfulResult("2026-01-01");
    });
    mocks.createSupabaseReadClient
      .mockReturnValueOnce(first.typedClient)
      .mockReturnValueOnce(second.typedClient);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(dailyPayloadSchema.parse(await response.json()).number).toBe(2);
    expect(second.query.eq).toHaveBeenCalledWith("publish_date", "2026-01-02");
  });

  it("returns a typed no-store error before launch without querying Supabase", async () => {
    vi.setSystemTime(new Date("2025-12-31T20:59:59.000Z"));

    const response = await GET();

    expect(response.status).toBe(404);
    expect(dailyErrorResponseSchema.parse(await response.json())).toEqual({
      error: {
        code: "DAILY_PUZZLE_NOT_FOUND",
        message: "لغز اليوم غير متاح.",
      },
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.createSupabaseReadClient).not.toHaveBeenCalled();
  });

  it("returns no-store when the current approved puzzle is missing", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    useQuery({ data: null, error: null });

    const response = await GET();

    expect(response.status).toBe(404);
    expect(dailyErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_PUZZLE_NOT_FOUND",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("never serves a future row even if the upstream result is inconsistent", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    useQuery(createSuccessfulResult("2026-01-02"));

    const response = await GET();

    expect(response.status).toBe(502);
    expect(dailyErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_PUZZLE_UNAVAILABLE",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects malformed puzzle data without caching the error", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    useQuery({
      data: { payload: { groups: [] }, publish_date: "2026-01-01" },
      error: null,
    });

    const response = await GET();

    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("maps Supabase failures to a typed no-store response", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    useQuery({ data: null, error: { message: "database unavailable" } });

    const response = await GET();

    expect(response.status).toBe(502);
    expect(dailyErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_PUZZLE_UNAVAILABLE",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("hides configuration failures behind a typed no-store response", async () => {
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    mocks.getServerEnv.mockImplementation(() => {
      throw new Error("secret configuration details");
    });

    const response = await GET();

    expect(response.status).toBe(500);
    expect(dailyErrorResponseSchema.parse(await response.json())).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
      },
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
