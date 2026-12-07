import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

import { POST as sessionStart } from "@/app/api/games/session/start/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { gameSessionStartResponseSchema } from "@/lib/api/game-payloads";
import { verifyGameSessionToken } from "@/lib/api/game-session-token";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { stubValidServerEnv } from "@/lib/testing/server-env";

function post(body: unknown): Request {
  return new Request("http://localhost/api/games/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  stubValidServerEnv();
  clearDistributedRateLimitFallbacksForTests();
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/games/session/start", () => {
  it("rejects guests with typed 401 UNAUTHORIZED", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await sessionStart(post({ game: "matrix" }));
    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
  });

  it("issues signed HMAC session tokens bound to userId and game", async () => {
    for (const game of ["matrix", "n_back", "reverse_recall"] as const) {
      const response = await sessionStart(post({ game }));
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");

      const body = gameSessionStartResponseSchema.parse(await response.json());
      const verified = verifyGameSessionToken(body.session_token, {
        expectedUserId: "user-1",
        expectedGame: game,
      });
      expect(verified).not.toBeNull();
    }
  });

  it("rejects unsupported game names with 400 INVALID_PAYLOAD", async () => {
    const response = await sessionStart(post({ game: "speed_blitz" }));
    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });

  it("rate-limits per userId and emits Retry-After on 429", async () => {
    for (let i = 0; i < 30; i += 1) {
      const okRes = await sessionStart(post({ game: "matrix" }));
      expect(okRes.status).toBe(200);
    }

    const blocked = await sessionStart(post({ game: "matrix" }));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(gameErrorResponseSchema.parse(await blocked.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });
});
