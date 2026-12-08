import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createGuestClaimToken,
  createGuestStartToken,
  GUEST_CLAIM_TTL_MS,
  GUEST_START_TTL_MS,
  verifyGuestClaimToken,
  verifyGuestStartToken,
} from "@/lib/api/guest-claim-token";
import { stubValidServerEnv } from "@/lib/testing/server-env";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
  stubValidServerEnv();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("guest-claim-token", () => {
  it("mints and verifies guest start tokens with bound metadata", () => {
    const token = createGuestStartToken({
      game: "word_connections",
      puzzleId: "123e4567-e89b-42d3-a456-426614174000",
    });

    const verified = verifyGuestStartToken(token, {
      expectedGame: "word_connections",
      expectedPuzzleId: "123e4567-e89b-42d3-a456-426614174000",
    });

    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.payload.game).toBe("word_connections");
      expect(verified.payload.puzzleId).toBe("123e4567-e89b-42d3-a456-426614174000");
    }
  });

  it("enforces exact 15-minute expiry and 2-hour start window", () => {
    const startToken = createGuestStartToken({ game: "matrix" });
    const claimToken = createGuestClaimToken({
      nonce: "123e4567-e89b-42d3-a456-426614174001",
      game: "matrix",
      mode: null,
      score: 0,
      payload: { best_level: 5 },
    });

    expect(
      verifyGuestClaimToken(claimToken, { nowMs: Date.now() + GUEST_CLAIM_TTL_MS }).ok,
    ).toBe(true);

    const expiredClaim = verifyGuestClaimToken(claimToken, {
      nowMs: Date.now() + GUEST_CLAIM_TTL_MS + 1,
    });
    expect(expiredClaim).toEqual({ ok: false, reason: "expired" });

    expect(
      verifyGuestStartToken(startToken, { nowMs: Date.now() + GUEST_START_TTL_MS }).ok,
    ).toBe(true);

    const expiredStart = verifyGuestStartToken(startToken, {
      nowMs: Date.now() + GUEST_START_TTL_MS + 1,
    });
    expect(expiredStart).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects tampered signatures and cross-game claims", () => {
    const claimToken = createGuestClaimToken({
      nonce: "123e4567-e89b-42d3-a456-426614174002",
      game: "sudoku",
      mode: "4",
      score: 0,
      payload: { challenge_nonce: "123e4567-e89b-42d3-a456-426614174002" },
    });

    const [encoded, signature] = claimToken.split(".");
    const tamperedSig = `${encoded}.${signature!.slice(0, -1)}${signature!.endsWith("a") ? "b" : "a"}`;
    const tamperedBody = `${Buffer.from('{"v":1}').toString("base64url")}.${signature}`;

    expect(verifyGuestClaimToken(tamperedSig)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(verifyGuestClaimToken(tamperedBody)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(verifyGuestClaimToken(claimToken, { expectedGame: "matrix" })).toEqual({
      ok: false,
      reason: "mismatch",
    });
  });
});
