import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import {
  SUDOKU_CHALLENGE_TOKEN_TTL_MS,
  SUDOKU_CHALLENGE_TOKEN_VERSION,
  createSudokuChallengeToken,
  hashSudokuSolution,
  signSudokuChallengeToken,
  verifySudokuChallengeSolution,
  verifySudokuChallengeToken,
} from "@/lib/api/sudoku-challenge-token";
import { generateSolvedGrid } from "@/lib/game/sudoku-generator";
import type { SudokuSize } from "@/lib/game/sudoku";
import { stubValidServerEnv } from "@/lib/testing/server-env";

const SIZE_4_SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
const SAMPLE_NONCE = "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de431";

function createDeterministicSolution(size: SudokuSize): number[] {
  let state = (size * 97) >>> 0;
  return generateSolvedGrid(size, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

function decodePayloadSegment(token: string): Record<string, unknown> {
  const [encodedPayload] = token.split(".");
  return JSON.parse(
    Buffer.from(encodedPayload!, "base64url").toString("utf8"),
  ) as Record<string, unknown>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T10:00:00.000Z"));
  stubValidServerEnv();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("sudoku challenge token", () => {
  it("creates and verifies tokens for signed-in users and guests across all sizes", () => {
    for (const size of [4, 6, 9] as const) {
      const solution = createDeterministicSolution(size);
      const userToken = createSudokuChallengeToken({
        userId: "user-123",
        size,
        solution,
      });
      const verifiedUser = verifySudokuChallengeToken(userToken, {
        expectedUserId: "user-123",
        expectedSize: size,
      });

      expect(verifiedUser).not.toBeNull();
      expect(verifiedUser?.v).toBe(SUDOKU_CHALLENGE_TOKEN_VERSION);
      expect(verifiedUser?.userId).toBe("user-123");
      expect(verifiedUser?.size).toBe(size);
      expect(verifiedUser?.solutionHash).toBe(hashSudokuSolution(solution));
      expect(verifiedUser?.issuedAtMs).toBe(Date.now());
      expect(verifiedUser?.nonce).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      const guestToken = createSudokuChallengeToken({
        userId: null,
        size,
        solution,
      });
      const verifiedGuest = verifySudokuChallengeToken(guestToken, {
        expectedUserId: null,
        expectedSize: size,
      });
      expect(verifiedGuest?.userId).toBeNull();
      expect(verifiedGuest?.size).toBe(size);
    }
  });

  it("never embeds the solution or givens inside the token payload", () => {
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SIZE_4_SOLUTION,
      nonce: SAMPLE_NONCE,
    });
    const [encodedPayload] = token.split(".");
    const rawDecoded = Buffer.from(encodedPayload!, "base64url").toString("utf8");
    const decoded = decodePayloadSegment(token);

    expect(Object.keys(decoded).sort()).toEqual([
      "issuedAtMs",
      "nonce",
      "size",
      "solutionHash",
      "userId",
      "v",
    ]);
    expect(Object.hasOwn(decoded, "solution")).toBe(false);
    expect(Object.hasOwn(decoded, "givens")).toBe(false);
    expect(rawDecoded).not.toContain(JSON.stringify(SIZE_4_SOLUTION));
    expect(rawDecoded).not.toContain(SIZE_4_SOLUTION.join(","));
  });

  it("rejects tampered payloads, altered signatures, malformed tokens, and wrong secrets", () => {
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SIZE_4_SOLUTION,
      nonce: SAMPLE_NONCE,
    });
    const [encodedPayload, signature] = token.split(".");

    const tamperedPayload = Buffer.from(
      JSON.stringify({
        ...decodePayloadSegment(token),
        userId: "attacker",
      }),
      "utf8",
    ).toString("base64url");
    expect(verifySudokuChallengeToken(`${tamperedPayload}.${signature}`)).toBeNull();

    const flippedChar = signature![0] === "a" ? "b" : "a";
    expect(
      verifySudokuChallengeToken(
        `${encodedPayload}.${flippedChar}${signature!.slice(1)}`,
      ),
    ).toBeNull();
    expect(verifySudokuChallengeToken(`${token}extra`)).toBeNull();
    expect(verifySudokuChallengeToken(`${token}.extra`)).toBeNull();
    expect(verifySudokuChallengeToken("")).toBeNull();
    expect(verifySudokuChallengeToken("not-a-token")).toBeNull();
    expect(verifySudokuChallengeToken(`${encodedPayload}=.${signature}`)).toBeNull();
    expect(
      verifySudokuChallengeToken(token, {
        secret: "a-completely-different-signing-secret-1234",
      }),
    ).toBeNull();
  });

  it("maintains domain separation from Speed Blitz tokens and raw HMAC payloads", () => {
    const blitzToken = signGuestBlitzRunToken({
      v: 1,
      issuedIds: [1],
      answeredIds: [],
      startedAtMs: Date.now(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      correct: 0,
      wrong: 0,
    });
    expect(verifySudokuChallengeToken(blitzToken)).toBeNull();

    // Even a payload with the exact sudoku schema signed under the wrong domain fails.
    const rawPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        nonce: SAMPLE_NONCE,
        userId: "user-1",
        size: 4,
        solutionHash: hashSudokuSolution(SIZE_4_SOLUTION),
        issuedAtMs: Date.now(),
      }),
      "utf8",
    ).toString("base64url");
    const wrongDomainSig = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
      .update(`madarik-blitz-guest:${rawPayload}`)
      .digest("base64url");
    expect(verifySudokuChallengeToken(`${rawPayload}.${wrongDomainSig}`)).toBeNull();

    // Extra unexpected keys are rejected by strictObject even if validly signed.
    const extraFieldPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        nonce: SAMPLE_NONCE,
        userId: "user-1",
        size: 4,
        solutionHash: hashSudokuSolution(SIZE_4_SOLUTION),
        issuedAtMs: Date.now(),
        extra: true,
      }),
      "utf8",
    ).toString("base64url");
    const extraSig = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
      .update(`madarik-sudoku-challenge:${extraFieldPayload}`)
      .digest("base64url");
    expect(verifySudokuChallengeToken(`${extraFieldPayload}.${extraSig}`)).toBeNull();
  });

  it("enforces the 24-hour expiration window and rejects future timestamps", () => {
    const issuedAtMs = Date.now();
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 9,
      solution: createDeterministicSolution(9),
      issuedAtMs,
    });

    expect(verifySudokuChallengeToken(token, { nowMs: issuedAtMs })).not.toBeNull();

    vi.advanceTimersByTime(SUDOKU_CHALLENGE_TOKEN_TTL_MS);
    expect(verifySudokuChallengeToken(token)).not.toBeNull();

    vi.advanceTimersByTime(1);
    expect(verifySudokuChallengeToken(token)).toBeNull();

    expect(verifySudokuChallengeToken(token, { nowMs: issuedAtMs - 1 })).toBeNull();
    expect(verifySudokuChallengeToken(token, { nowMs: Number.NaN })).toBeNull();
    expect(
      verifySudokuChallengeToken(token, { nowMs: issuedAtMs, ttlMs: -1 }),
    ).toBeNull();
  });

  it("enforces userId and size bindings, including guest vs signed-in isolation", () => {
    const userToken = createSudokuChallengeToken({
      userId: "user-1",
      size: 6,
      solution: createDeterministicSolution(6),
    });
    const guestToken = createSudokuChallengeToken({
      userId: null,
      size: 4,
      solution: SIZE_4_SOLUTION,
    });

    expect(
      verifySudokuChallengeToken(userToken, { expectedUserId: "user-2" }),
    ).toBeNull();
    expect(verifySudokuChallengeToken(userToken, { expectedUserId: null })).toBeNull();
    expect(
      verifySudokuChallengeToken(guestToken, { expectedUserId: "user-1" }),
    ).toBeNull();
    expect(verifySudokuChallengeToken(userToken, { expectedSize: 4 })).toBeNull();
    expect(verifySudokuChallengeToken(userToken, { expectedSize: 9 })).toBeNull();
    expect(
      verifySudokuChallengeToken(userToken, {
        expectedUserId: "user-1",
        expectedSize: 6,
      }),
    ).not.toBeNull();
  });

  it("verifies submitted solutions against solutionHash and rejects mismatches", () => {
    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SIZE_4_SOLUTION,
    });
    const verified = verifySudokuChallengeToken(token, { expectedUserId: "user-1" });
    expect(verified).not.toBeNull();

    expect(verifySudokuChallengeSolution(verified!, SIZE_4_SOLUTION)).toBe(true);

    const wrongDigit = [...SIZE_4_SOLUTION];
    wrongDigit[0] = 2;
    expect(verifySudokuChallengeSolution(verified!, wrongDigit)).toBe(false);

    // 2D matrix shape must not match flat grid hash.
    const nested = [
      [1, 2, 3, 4],
      [3, 4, 1, 2],
      [2, 1, 4, 3],
      [4, 3, 2, 1],
    ];
    expect(verifySudokuChallengeSolution(verified!, nested)).toBe(false);
    expect(verifySudokuChallengeSolution(verified!, [])).toBe(false);
  });

  it("rejects invalid inputs on creation and signing", () => {
    const brokenSolution = [...SIZE_4_SOLUTION];
    brokenSolution[0] = 2;
    expect(() =>
      createSudokuChallengeToken({
        userId: "user-1",
        size: 4,
        solution: brokenSolution,
      }),
    ).toThrow(RangeError);

    expect(() =>
      createSudokuChallengeToken({
        userId: "",
        size: 4,
        solution: SIZE_4_SOLUTION,
      }),
    ).toThrow();

    expect(() =>
      signSudokuChallengeToken(
        {
          v: 1,
          nonce: SAMPLE_NONCE,
          userId: "user-1",
          size: 4,
          solutionHash: hashSudokuSolution(SIZE_4_SOLUTION),
          issuedAtMs: Date.now(),
        },
        "",
      ),
    ).toThrow();

    const validToken = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SIZE_4_SOLUTION,
    });
    expect(() => verifySudokuChallengeToken(validToken, { secret: "" })).toThrow();
  });

  it("uses MADARIK_GAME_SIGNING_SECRET when set so BETTER_AUTH_SECRET rotation does not invalidate tokens", () => {
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", "game-signing-secret-0123456789abcdef01");

    const token = createSudokuChallengeToken({
      userId: "user-1",
      size: 4,
      solution: SIZE_4_SOLUTION,
    });

    // Rotating BETTER_AUTH_SECRET does not affect Sudoku challenge token verification.
    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-auth-secret-fedcba987654321000");

    const verified = verifySudokuChallengeToken(token, { expectedUserId: "user-1" });
    expect(verified).not.toBeNull();
    expect(
      verifySudokuChallengeToken(token, { secret: process.env.BETTER_AUTH_SECRET }),
    ).toBeNull();
  });
});
