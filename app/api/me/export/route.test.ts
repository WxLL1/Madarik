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

import { GET as exportMe } from "@/app/api/me/export/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  accountExportSchema,
  buildAccountExport,
  buildExportFilename,
} from "@/lib/api/me-export";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SESSION = {
  session: { token: "secret-token", ipAddress: "203.0.113.9" },
  user: {
    id: "user-1",
    name: "سارة",
    email: "sara@example.com",
    createdAt: new Date("2026-11-27T10:00:00.000Z"),
  },
};

function setupExportClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function enqueueAll(
  client: SupabaseClientMock,
  overrides: Record<string, unknown> = {},
) {
  client.enqueue("profiles", {
    data: { id: "user-1", display_name: "سارة", timezone: "Asia/Riyadh" },
    error: null,
  });
  client.enqueue("user_stats", {
    data: { user_id: "user-1", total_xp: 120, best_streak: 3 },
    error: null,
  });
  client.enqueue("game_progress", {
    data: [{ user_id: "user-1", game: "matrix", best_level: 5 }],
    error: null,
  });
  client.enqueue("game_results", {
    data: [{ id: 1, user_id: "user-1", game: "matrix", score: 5 }],
    error: null,
    ...overrides,
  });
  client.enqueue("blitz_runs", {
    data: [{ id: "run-1", score: 40 }],
    error: null,
  });
  client.enqueue("user_achievements", {
    data: [{ user_id: "user-1", achievement_key: "first_result" }],
    error: null,
  });
  client.enqueue("achievements", {
    data: [{ key: "first_result", title: "البداية", description: "أول نتيجة" }],
    error: null,
  });
  client.enqueue("daily_challenge_completions", { data: [], error: null });
  client.enqueue("user_milestones", { data: [], error: null });
}

describe("buildAccountExport", () => {
  it("strips the user_id ownership column and keeps a strict shape", () => {
    const archive = buildAccountExport({
      now: new Date("2026-12-08T12:00:00.000Z"),
      account: {
        id: "user-1",
        name: "سارة",
        email: "sara@example.com",
        createdAt: new Date("2026-11-27T10:00:00.000Z"),
      },
      profile: { id: "user-1", display_name: "سارة" },
      stats: { user_id: "user-1", total_xp: 10 },
      gameProgress: [{ user_id: "user-1", game: "matrix" }],
      gameResults: [],
      blitzRuns: [],
      achievements: [{ user_id: "user-1", achievement_key: "first_result" }],
      dailyChallengeCompletions: [],
      milestones: [],
    });

    expect(accountExportSchema.safeParse(archive).success).toBe(true);
    expect(archive.stats).toEqual({ total_xp: 10 });
    expect(archive.gameProgress).toEqual([{ game: "matrix" }]);
    expect(archive.achievements).toEqual([{ achievement_key: "first_result" }]);
    expect(archive.exportedAt).toBe("2026-12-08T12:00:00.000Z");
    expect(buildExportFilename(new Date("2026-12-08T12:00:00.000Z"))).toBe(
      "madarik-data-2026-12-08.json",
    );
  });
});

describe("GET /api/me/export", () => {
  beforeEach(() => {
    mocks.connection.mockResolvedValue(undefined);
    mocks.requireUser.mockResolvedValue(SESSION);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 for guests without touching the database", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await exportMe();

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("verifies the session against the database, not the cookie cache", async () => {
    enqueueAll(setupExportClient());

    await exportMe();

    expect(mocks.requireUser).toHaveBeenCalledWith({ disableCookieCache: true });
  });

  it("downloads a no-store JSON archive without tokens or IP addresses", async () => {
    enqueueAll(setupExportClient());

    const response = await exportMe();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="madarik-data-\d{4}-\d{2}-\d{2}\.json"$/,
    );

    const text = await response.text();
    expect(text).not.toContain("secret-token");
    expect(text).not.toContain("203.0.113.9");

    const archive = accountExportSchema.parse(JSON.parse(text));
    expect(archive.account.email).toBe("sara@example.com");
    expect(archive.profile).toMatchObject({ display_name: "سارة" });
    expect(archive.stats).toEqual({ total_xp: 120, best_streak: 3 });
    expect(archive.gameResults).toEqual([{ id: 1, game: "matrix", score: 5 }]);
    expect(archive.blitzRuns).toEqual([{ id: "run-1", score: 40 }]);
    expect(archive.achievements).toEqual([
      {
        achievement_key: "first_result",
        title: "البداية",
        description: "أول نتيجة",
      },
    ]);
  });

  it("enforces the per-user rate limit with Retry-After on the 6th export request", async () => {
    mocks.requireUser.mockResolvedValue({
      ...SESSION,
      user: { ...SESSION.user, id: "user-rate-limit" },
    });

    for (let index = 0; index < 5; index++) {
      enqueueAll(setupExportClient());
      const ok = await exportMe();
      expect(ok.status).toBe(200);
    }

    const limited = await exportMe();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(gameErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });

  it("returns a typed 500 when any query fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    enqueueAll(setupExportClient(), { data: null, error: { message: "db down" } });

    const response = await exportMe();

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
    errorSpy.mockRestore();
  });
});
