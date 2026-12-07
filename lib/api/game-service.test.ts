import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  UnauthorizedError: class UnauthorizedError extends Error {},
  createSupabaseServiceRoleClient: vi.fn(),
  safeRevalidateLeaderboard: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/api/public-cache", () => ({
  safeRevalidateLeaderboard: mocks.safeRevalidateLeaderboard,
}));

import {
  CANONICAL_JSON_MAX_BYTES,
  CANONICAL_JSON_MAX_DEPTH,
  CANONICAL_JSON_MAX_KEYS,
} from "@/lib/api/canonical-json";
import { parseGameBody, withGameRoute } from "@/lib/api/game-service";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";

describe("parseGameBody", () => {
  const schema = z.unknown();

  it("accepts a normal JSON payload", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true, items: [1, 2, 3] }),
    });

    const parsed = await parseGameBody(schema, request);
    expect(parsed.ok).toBe(true);
  });

  it("rejects requests whose Content-Length exceeds the 64 KB bound", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(CANONICAL_JSON_MAX_BYTES + 1),
      },
      body: JSON.stringify({ ok: true }),
    });

    const parsed = await parseGameBody(schema, request);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
      expect(
        gameErrorResponseSchema.parse(await parsed.response.json()).error.code,
      ).toBe("INVALID_PAYLOAD");
    }
  });

  it("rejects streamed request bodies exceeding 64 KB even without Content-Length", async () => {
    const oversized = JSON.stringify({
      data: "a".repeat(CANONICAL_JSON_MAX_BYTES + 100),
    });
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      body: oversized,
    });

    const parsed = await parseGameBody(schema, request);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
    }
  });

  it("rejects JSON nesting deeper than maxDepth", async () => {
    let nested: unknown = { leaf: 1 };
    for (let i = 0; i < CANONICAL_JSON_MAX_DEPTH; i++) {
      nested = { child: nested };
    }
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify(nested),
    });

    const parsed = await parseGameBody(schema, request);
    expect(parsed.ok).toBe(false);
  });

  it("rejects JSON payloads exceeding maxKeys", async () => {
    const wide: Record<string, number> = {};
    for (let i = 0; i <= CANONICAL_JSON_MAX_KEYS; i++) {
      wide[`k${i}`] = 1;
    }
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify(wide),
    });

    const parsed = await parseGameBody(schema, request);
    expect(parsed.ok).toBe(false);
  });
});

describe("withGameRoute", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs structured JSON on unexpected errors and returns INTERNAL_ERROR", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await withGameRoute(async () => {
      throw new Error("boom");
    }, "/api/games/test");

    expect(response.status).toBe(500);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INTERNAL_ERROR",
    );
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0])) as Record<
      string,
      unknown
    >;
    expect(logged.level).toBe("error");
    expect(logged.route).toBe("/api/games/test");
    expect(logged.code).toBe("INTERNAL_ERROR");
    expect(logged.errorMessage).toBe("boom");
  });
});
