import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  claimSessionNonce,
  clearSessionNoncesForTests,
  createGameSessionToken,
  getDailyStagesMinimumDurationMs,
  getMatrixMinimumDurationMs,
  getNBackMinimumDurationMs,
  getReverseRecallMinimumDurationMs,
  getWordConnectionsMinimumDurationMs,
  hasElapsedMinimumDuration,
  releaseSessionNonce,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import type { Database } from "@/lib/supabase/database.types";
import { stubValidServerEnv } from "@/lib/testing/server-env";

const PUZZLE_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  stubValidServerEnv();
  clearSessionNoncesForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-07T12:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("game session tokens", () => {
  it("mints and verifies HMAC-signed tokens across client-scored games", () => {
    const token = createGameSessionToken({
      userId: "user-1",
      game: "word_connections",
      puzzleId: PUZZLE_ID,
      nowMs: Date.now() - 10_000,
    });

    const verified = verifyGameSessionToken(token, {
      expectedUserId: "user-1",
      expectedGame: "word_connections",
      expectedPuzzleId: PUZZLE_ID,
    });

    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe("user-1");
    expect(verified?.puzzleId).toBe(PUZZLE_ID);
  });

  it("rejects tampered signatures, wrong users, wrong games, and wrong puzzle/day", () => {
    const token = createGameSessionToken({
      userId: "user-1",
      game: "daily_puzzle",
      day: "2026-12-07",
      draftCount: 2,
    });

    const [encoded, sig] = token.split(".");
    const tamperedSig = `${encoded}.${sig!.slice(0, -1)}${sig!.endsWith("a") ? "b" : "a"}`;

    expect(
      verifyGameSessionToken(tamperedSig, {
        expectedUserId: "user-1",
        expectedGame: "daily_puzzle",
        expectedDay: "2026-12-07",
      }),
    ).toBeNull();

    expect(
      verifyGameSessionToken(token, {
        expectedUserId: "user-2",
        expectedGame: "daily_puzzle",
        expectedDay: "2026-12-07",
      }),
    ).toBeNull();

    expect(
      verifyGameSessionToken(token, {
        expectedUserId: "user-1",
        expectedGame: "matrix",
      }),
    ).toBeNull();

    expect(
      verifyGameSessionToken(token, {
        expectedUserId: "user-1",
        expectedGame: "daily_puzzle",
        expectedDay: "2026-12-08",
      }),
    ).toBeNull();
  });

  it("rejects expired or future-dated tokens", () => {
    const now = Date.now();
    const expiredToken = createGameSessionToken({
      userId: "user-1",
      game: "matrix",
      nowMs: now - 3 * 60 * 60 * 1_000,
    });

    expect(
      verifyGameSessionToken(expiredToken, {
        expectedUserId: "user-1",
        expectedGame: "matrix",
      }),
    ).toBeNull();

    const futureToken = createGameSessionToken({
      userId: "user-1",
      game: "matrix",
      nowMs: now + 60_000,
    });

    expect(
      verifyGameSessionToken(futureToken, {
        expectedUserId: "user-1",
        expectedGame: "matrix",
      }),
    ).toBeNull();
  });

  it("enforces plausible minimum durations per game and daily stage slice", () => {
    expect(getMatrixMinimumDurationMs(1)).toBeGreaterThanOrEqual(4_000);
    expect(getMatrixMinimumDurationMs(10)).toBeGreaterThan(
      getMatrixMinimumDurationMs(1),
    );
    expect(getNBackMinimumDurationMs()).toBe(38_400);
    expect(getReverseRecallMinimumDurationMs(0)).toBe(4_320);
    expect(getReverseRecallMinimumDurationMs(4)).toBeGreaterThan(15_000);
    expect(getWordConnectionsMinimumDurationMs()).toBe(3_500);
    expect(getDailyStagesMinimumDurationMs("2026-12-07", 0, 6)).toBeGreaterThan(20_000);
    expect(getDailyStagesMinimumDurationMs("2026-12-07", 5, 5)).toBe(0);
    expect(
      getDailyStagesMinimumDurationMs(
        "2026-12-07",
        0,
        6,
        Array.from({ length: 6 }, () => ({ passed: false })),
      ),
    ).toBe(0);

    const token = verifyGameSessionToken(
      createGameSessionToken({
        userId: "user-1",
        game: "n_back",
        nowMs: Date.now() - 5_000,
      }),
      { expectedUserId: "user-1", expectedGame: "n_back" },
    )!;

    expect(hasElapsedMinimumDuration(token, getNBackMinimumDurationMs())).toBe(false);
    expect(
      hasElapsedMinimumDuration(
        token,
        getNBackMinimumDurationMs(),
        Date.now() + 40_000,
      ),
    ).toBe(true);
  });

  it("claims and releases session nonces via Postgres RPC in production mode", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "db error" } })
      .mockResolvedValueOnce({ data: null, error: null });

    const client = { rpc } as unknown as Pick<SupabaseClient<Database>, "rpc">;
    const token = verifyGameSessionToken(
      createGameSessionToken({ userId: "user-1", game: "matrix" }),
      { expectedUserId: "user-1", expectedGame: "matrix" },
    )!;

    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await claimSessionNonce({ client, token, forceRpc: true })).toBe("claimed");
    expect(await claimSessionNonce({ client, token, forceRpc: true })).toBe("replayed");
    expect(await claimSessionNonce({ client, token, forceRpc: true })).toBe("error");

    await releaseSessionNonce({ client, token, forceRpc: true });
    expect(rpc).toHaveBeenCalledWith("release_session_nonce", {
      p_nonce: token.nonce,
      p_user_id: "user-1",
    });
  });

  it("uses MADARIK_GAME_SIGNING_SECRET independently from BETTER_AUTH_SECRET rotation", () => {
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", "game-signing-secret-0123456789abcdef01");

    const token = createGameSessionToken({
      userId: "user-1",
      game: "matrix",
    });

    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-auth-secret-fedcba987654321000");

    expect(
      verifyGameSessionToken(token, {
        expectedUserId: "user-1",
        expectedGame: "matrix",
      }),
    ).not.toBeNull();
  });
});
