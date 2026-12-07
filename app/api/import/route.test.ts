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
import { POST as importProgress } from "@/app/api/import/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { progressImportSummarySchema } from "@/lib/api/import";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

const SUMMARY = {
  imported_days: 2,
  matrix_imported: true,
  streak: { current: 2, best: 5 },
};

const REQUEST = {
  best_streak: 5,
  matrix: { best_level: 6, plays: 12 },
  daily_records: [
    {
      platform_day: "2026-11-27",
      outcome: "win",
      mistakes: 0,
      elapsed_ms: 65_000,
    },
    {
      platform_day: "2026-11-28",
      outcome: "loss",
      mistakes: 4,
      elapsed_ms: 30_000,
    },
  ],
};

function post(body: unknown, ip = "10.0.0.1"): Request {
  return new Request("http://localhost/api/import", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/import", () => {
  it("answers guests with a typed 401 and never imports", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());
    const response = await importProgress(post(REQUEST, "10.0.0.1"));
    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("funnels the validated device payload through import_local_progress", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await importProgress(post(REQUEST, "10.0.0.2"));
    expect(response.status).toBe(200);
    expect(progressImportSummarySchema.parse(await response.json())).toEqual(SUMMARY);
    expect(client.rpc).toHaveBeenCalledWith("import_local_progress", {
      p_user: "user-1",
      p_payload: REQUEST,
    });
  });

  it("maps IMPORT_NOT_ELIGIBLE to a typed 409", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "IMPORT_NOT_ELIGIBLE: the account already holds progress" },
    });

    const response = await importProgress(post(REQUEST, "10.0.0.3"));
    expect(response.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "IMPORT_NOT_ELIGIBLE",
    );
  });

  it("maps the SQL window rejection of a future day to a typed 400", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);
    client.rpc.mockResolvedValue({
      data: null,
      error: {
        message:
          "INVALID_PAYLOAD: daily record day 2026-12-01 is outside the 90-day window",
      },
    });

    const response = await importProgress(post(REQUEST, "10.0.0.5"));

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });

  it("rejects duplicate daily records for the same day", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const response = await importProgress(
      post(
        {
          best_streak: 0,
          matrix: null,
          daily_records: [
            {
              platform_day: "2026-11-27",
              outcome: "win",
              mistakes: 0,
              elapsed_ms: 1_000,
            },
            {
              platform_day: "2026-11-27",
              outcome: "loss",
              mistakes: 4,
              elapsed_ms: 1_000,
            },
          ],
        },
        "10.0.0.6",
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects a matrix entry without a reached level", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const response = await importProgress(
      post(
        {
          best_streak: 0,
          matrix: { best_level: 0, plays: 4 },
          daily_records: [],
        },
        "10.0.0.7",
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects more than 90 daily records", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const records = Array.from({ length: 91 }, (_, index) => {
      const date = new Date("2026-11-29T00:00:00Z");
      date.setUTCDate(date.getUTCDate() - (index + 1));
      return {
        platform_day: date.toISOString().slice(0, 10),
        outcome: "win",
        mistakes: 0,
        elapsed_ms: 1_000,
      };
    });

    const response = await importProgress(
      post({ best_streak: 0, matrix: null, daily_records: records }, "10.0.0.8"),
    );

    expect(response.status).toBe(400);
  });

  it("rejects absurd matrix play counts above IMPORT_MAX_MATRIX_PLAYS", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    const response = await importProgress(
      post(
        {
          best_streak: 0,
          matrix: { best_level: 5, plays: 100_001 },
          daily_records: [],
        },
        "10.0.0.9",
      ),
    );

    expect(response.status).toBe(400);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("answers a database failure with a typed 500", async () => {
    const client = createSupabaseClientMock();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "connection refused" },
    });

    const response = await importProgress(post(REQUEST, "10.0.0.4"));
    expect(response.status).toBe(500);
  });
});
