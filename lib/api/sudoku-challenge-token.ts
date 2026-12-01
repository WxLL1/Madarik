import "server-only";

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { canonicalJson } from "@/lib/api/canonical-json";
import { getServerEnv } from "@/lib/env.server";
import {
  isCompleteSolution,
  sudokuSizeSchema,
  type SudokuGrid,
  type SudokuSize,
} from "@/lib/game/sudoku";

export const SUDOKU_CHALLENGE_TOKEN_VERSION = 1 as const;

/** 24-hour validity window so players can finish 9×9 puzzles across breaks. */
export const SUDOKU_CHALLENGE_TOKEN_TTL_MS = 24 * 60 * 60 * 1_000;

const TOKEN_SIGNATURE_DOMAIN = "madarik-sudoku-challenge";
const BASE64URL_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export const sudokuChallengeTokenPayloadSchema = z.strictObject({
  v: z.literal(SUDOKU_CHALLENGE_TOKEN_VERSION),
  nonce: z.uuid(),
  userId: z.string().min(1).nullable(),
  size: sudokuSizeSchema,
  solutionHash: z.string().regex(SHA256_HEX_PATTERN),
  issuedAtMs: z.number().int().positive(),
});

export type SudokuChallengeTokenPayload = z.infer<
  typeof sudokuChallengeTokenPayloadSchema
>;

export interface CreateSudokuChallengeTokenInput {
  readonly userId: string | null;
  readonly size: SudokuSize;
  readonly solution: SudokuGrid;
  readonly nonce?: string;
  readonly issuedAtMs?: number;
}

export interface VerifySudokuChallengeTokenOptions {
  readonly expectedUserId?: string | null;
  readonly expectedSize?: SudokuSize;
  readonly nowMs?: number;
  readonly ttlMs?: number;
  readonly secret?: string;
}

function assertNonEmptySecret(secret: string): string {
  if (secret.length === 0) {
    throw new Error("Sudoku challenge token secret must not be empty.");
  }
  return secret;
}

function constantTimeEqualUtf8(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  return (
    leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function computeSignature(encodedPayload: string, secret: string): string {
  return createHmac("sha256", assertNonEmptySecret(secret))
    .update(`${TOKEN_SIGNATURE_DOMAIN}:${encodedPayload}`)
    .digest("base64url");
}

/**
 * Computes the SHA-256 hex digest of a canonically serialized Sudoku solution
 * so the server can validate submissions without storing or leaking solutions.
 */
export function hashSudokuSolution(solution: unknown): string {
  return createHash("sha256").update(canonicalJson(solution)).digest("hex");
}

/**
 * Signs a validated Sudoku challenge payload with HMAC-SHA256. Prefer
 * `createSudokuChallengeToken` in routes so solution validation and hashing
 * stay centralized.
 */
export function signSudokuChallengeToken(
  payload: SudokuChallengeTokenPayload,
  secret = getServerEnv().BETTER_AUTH_SECRET,
): string {
  const validated = sudokuChallengeTokenPayloadSchema.parse(payload);
  const encodedPayload = Buffer.from(JSON.stringify(validated), "utf8").toString(
    "base64url",
  );
  const signature = computeSignature(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

/**
 * Creates a signed challenge token for an on-demand generated Sudoku puzzle.
 * Never embeds the solution or givens inside the token payload.
 */
export function createSudokuChallengeToken(
  input: CreateSudokuChallengeTokenInput,
  secret = getServerEnv().BETTER_AUTH_SECRET,
): string {
  if (!isCompleteSolution(input.solution, input.size)) {
    throw new RangeError(
      `Cannot sign Sudoku challenge token: invalid ${input.size}×${input.size} solution.`,
    );
  }

  return signSudokuChallengeToken(
    {
      v: SUDOKU_CHALLENGE_TOKEN_VERSION,
      nonce: input.nonce ?? randomUUID(),
      userId: input.userId,
      size: input.size,
      solutionHash: hashSudokuSolution(input.solution),
      issuedAtMs: input.issuedAtMs ?? Date.now(),
    },
    secret,
  );
}

/**
 * Verifies the token's HMAC-SHA256 signature using `timingSafeEqual`, validates
 * its payload shape, enforces the `[issuedAtMs, issuedAtMs + ttlMs]` validity
 * window, and checks optional user/size bindings. Returns null on any failure.
 */
export function verifySudokuChallengeToken(
  token: string,
  options: VerifySudokuChallengeTokenOptions = {},
): SudokuChallengeTokenPayload | null {
  if (typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, signature] = parts;
  if (
    !encodedPayload ||
    !signature ||
    !BASE64URL_SEGMENT_PATTERN.test(encodedPayload) ||
    !BASE64URL_SEGMENT_PATTERN.test(signature)
  ) {
    return null;
  }

  const secret = options.secret ?? getServerEnv().BETTER_AUTH_SECRET;
  const expectedSignature = computeSignature(encodedPayload, secret);
  if (!constantTimeEqualUtf8(signature, expectedSignature)) {
    return null;
  }

  let parsedPayload: SudokuChallengeTokenPayload;
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    const parsed = sudokuChallengeTokenPayloadSchema.safeParse(decoded);
    if (!parsed.success) {
      return null;
    }
    parsedPayload = parsed.data;
  } catch {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const ttlMs = options.ttlMs ?? SUDOKU_CHALLENGE_TOKEN_TTL_MS;
  if (!Number.isFinite(nowMs) || !Number.isFinite(ttlMs) || ttlMs < 0) {
    return null;
  }
  if (nowMs < parsedPayload.issuedAtMs || nowMs - parsedPayload.issuedAtMs > ttlMs) {
    return null;
  }

  if (
    options.expectedUserId !== undefined &&
    parsedPayload.userId !== options.expectedUserId
  ) {
    return null;
  }

  if (
    options.expectedSize !== undefined &&
    parsedPayload.size !== options.expectedSize
  ) {
    return null;
  }

  return parsedPayload;
}

/**
 * Checks whether a submitted solution matches the token's `solutionHash` in
 * constant time.
 */
export function verifySudokuChallengeSolution(
  payload: Pick<SudokuChallengeTokenPayload, "solutionHash">,
  solution: unknown,
): boolean {
  const candidateHash = hashSudokuSolution(solution);
  return constantTimeEqualUtf8(candidateHash, payload.solutionHash);
}
