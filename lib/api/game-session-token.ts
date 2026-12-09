import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { logServerError } from "@/lib/api/server-log";
import { getGameSigningSecret } from "@/lib/api/game-signing-secret";
import { civilDateSchema } from "@/lib/game/civil-date-schema";
import {
  buildDailyStagePlan,
  DAILY_NBACK_STAGE_CONFIG,
  DAILY_REVERSE_RECALL_STAGE_CONFIG,
  DAILY_STAGE_COUNT,
} from "@/lib/game/daily-bundle";
import { MATRIX_REVEAL_DURATION_MS, MATRIX_STARTING_LIVES } from "@/lib/game/matrix";
import { NBACK_SESSION_STEPS, NBACK_STEP_DURATION_MS } from "@/lib/game/n-back";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { type GameKey } from "@/lib/progression/daily-challenges";
import {
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  REVERSE_RECALL_START_LENGTH,
  reverseRecallDisplayMs,
} from "@/lib/progression/adaptive";
import type { Database } from "@/lib/supabase/database.types";

const TOKEN_DOMAIN = "madarik-game-session";
const STANDALONE_SESSION_TTL_MS = 2 * 60 * 60 * 1_000;
const LONG_SESSION_TTL_MS = 24 * 60 * 60 * 1_000;
const CLOCK_SKEW_TOLERANCE_MS = 5_000;
const NONCE_PRUNE_GRACE_MS = 60_000;
const IN_MEMORY_NONCES_MAX_ENTRIES = 10_000;

export const CLIENT_SCORED_GAMES = [
  "matrix",
  "n_back",
  "reverse_recall",
  "word_connections",
  "daily_puzzle",
  "roots",
] as const;

export type ClientScoredGameKey = (typeof CLIENT_SCORED_GAMES)[number];

export const STANDALONE_SESSION_GAMES = ["matrix", "n_back", "reverse_recall"] as const;

export type StandaloneSessionGameKey = (typeof STANDALONE_SESSION_GAMES)[number];

const gameSessionTokenPayloadSchema = z.strictObject({
  v: z.literal(1),
  nonce: z.uuid(),
  userId: z.string().min(1),
  game: z.enum(CLIENT_SCORED_GAMES),
  issuedAtMs: z.number().int().min(0),
  puzzleId: z.uuid().optional(),
  day: civilDateSchema.optional(),
  draftCount: z
    .number()
    .int()
    .min(0)
    .max(DAILY_STAGE_COUNT - 1)
    .optional(),
  rootIds: z.array(z.number().int().positive()).length(3).optional(),
});

export type GameSessionTokenPayload = z.infer<typeof gameSessionTokenPayloadSchema>;

function getSessionTtlMs(game: ClientScoredGameKey): number {
  return game === "daily_puzzle" || game === "word_connections"
    ? LONG_SESSION_TTL_MS
    : STANDALONE_SESSION_TTL_MS;
}

function getSigningSecret(): string {
  return getGameSigningSecret();
}

function signEncodedPayload(encodedPayload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(`${TOKEN_DOMAIN}:${encodedPayload}`)
    .digest("base64url");
}

function signaturesMatch(expected: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export interface CreateGameSessionTokenInput {
  readonly userId: string;
  readonly game: ClientScoredGameKey;
  readonly puzzleId?: string;
  readonly day?: CivilDate;
  readonly draftCount?: number;
  readonly rootIds?: readonly [number, number, number];
  readonly nowMs?: number;
  readonly nonce?: string;
}

/**
 * Mints a server-signed HMAC-SHA256 game session token binding a user,
 * game mode, optional puzzle/day identity, and issue timestamp.
 */
export function createGameSessionToken(input: CreateGameSessionTokenInput): string {
  const payload = gameSessionTokenPayloadSchema.parse({
    v: 1,
    nonce: input.nonce ?? randomUUID(),
    userId: input.userId,
    game: input.game,
    issuedAtMs: Math.trunc(input.nowMs ?? Date.now()),
    ...(input.puzzleId !== undefined ? { puzzleId: input.puzzleId } : {}),
    ...(input.day !== undefined ? { day: input.day } : {}),
    ...(input.draftCount !== undefined ? { draftCount: input.draftCount } : {}),
    ...(input.rootIds !== undefined ? { rootIds: [...input.rootIds] } : {}),
  });

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signEncodedPayload(encoded);
  return `${encoded}.${signature}`;
}

export interface VerifyGameSessionTokenOptions {
  readonly expectedUserId: string;
  readonly expectedGame: ClientScoredGameKey;
  readonly expectedPuzzleId?: string;
  readonly expectedDay?: CivilDate;
  readonly nowMs?: number;
}

/**
 * Verifies signature, payload structure, expiration, bound user/game identity,
 * and optional puzzleId / day match in constant time.
 */
export function verifyGameSessionToken(
  token: string,
  options: VerifyGameSessionTokenOptions,
): GameSessionTokenPayload | null {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
    return null;
  }

  const encoded = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!encoded || !signature) {
    return null;
  }

  const expectedSig = signEncodedPayload(encoded);
  if (!signaturesMatch(expectedSig, signature)) {
    return null;
  }

  let rawJson: unknown;
  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    rawJson = JSON.parse(decoded);
  } catch {
    return null;
  }

  const parsed = gameSessionTokenPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    return null;
  }

  const payload = parsed.data;
  if (
    payload.userId !== options.expectedUserId ||
    payload.game !== options.expectedGame
  ) {
    return null;
  }

  if (
    options.expectedPuzzleId !== undefined &&
    payload.puzzleId !== options.expectedPuzzleId
  ) {
    return null;
  }

  if (options.expectedDay !== undefined && payload.day !== options.expectedDay) {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const ttlMs = getSessionTtlMs(payload.game);
  if (
    nowMs < payload.issuedAtMs - CLOCK_SKEW_TOLERANCE_MS ||
    nowMs - payload.issuedAtMs > ttlMs
  ) {
    return null;
  }

  return payload;
}

/**
 * Returns the minimum plausible elapsed duration (ms) for a finished run (or
 * slice of daily stages) with a 20% drift allowance so normal timers never fail.
 */
export function getMatrixMinimumDurationMs(bestLevel: number): number {
  const roundsWithReveal = Math.max(1, bestLevel - 1) + MATRIX_STARTING_LIVES;
  // Minimum reveals: (bestLevel - 1) wins + 3 losses = bestLevel + 2 reveals.
  const exactReveals = Math.max(
    MATRIX_STARTING_LIVES,
    bestLevel + (MATRIX_STARTING_LIVES - 1),
  );
  void roundsWithReveal;
  return Math.max(4_000, Math.round(exactReveals * MATRIX_REVEAL_DURATION_MS * 0.8));
}

export function getNBackMinimumDurationMs(): number {
  return Math.round(NBACK_SESSION_STEPS * NBACK_STEP_DURATION_MS * 0.8);
}

export function getReverseRecallMinimumDurationMs(levelsCompleted: number): number {
  let totalDisplayMs = 0;
  for (let i = 0; i < levelsCompleted; i += 1) {
    const len = Math.min(REVERSE_RECALL_MAX_LENGTH, REVERSE_RECALL_START_LENGTH + i);
    totalDisplayMs += reverseRecallDisplayMs(len);
  }
  const failLen = Math.min(
    REVERSE_RECALL_MAX_LENGTH,
    REVERSE_RECALL_START_LENGTH + levelsCompleted,
  );
  totalDisplayMs += REVERSE_RECALL_LIVES * reverseRecallDisplayMs(failLen);
  return Math.round(totalDisplayMs * 0.8);
}

export function getWordConnectionsMinimumDurationMs(): number {
  return 3_500;
}

/**
 * Computes minimum plausible duration across newly completed daily stages
 * `[fromStageIndex .. toStageCountExclusive)` on the given platform day.
 */
export function getDailyStagesMinimumDurationMs(
  day: CivilDate,
  fromStageIndex: number,
  toStageCountExclusive: number,
  stages?: ReadonlyArray<{ readonly passed: boolean }>,
): number {
  if (toStageCountExclusive <= fromStageIndex) {
    return 0;
  }

  const plan = buildDailyStagePlan(day);
  let totalMs = 0;

  for (let i = fromStageIndex; i < toStageCountExclusive; i += 1) {
    const slot = plan[i];
    if (!slot) {
      continue;
    }

    if (stages && stages[i]?.passed === false) {
      continue;
    }

    switch (slot.game) {
      case "word_connections":
        totalMs += 1_500;
        break;
      case "matrix":
        totalMs += Math.round(MATRIX_REVEAL_DURATION_MS * 0.8);
        break;
      case "n_back":
        totalMs += Math.round(
          DAILY_NBACK_STAGE_CONFIG[slot.difficulty].stepCount *
            NBACK_STEP_DURATION_MS *
            0.8,
        );
        break;
      case "reverse_recall":
        totalMs += Math.round(
          reverseRecallDisplayMs(
            DAILY_REVERSE_RECALL_STAGE_CONFIG[slot.difficulty].length,
          ) * 0.8,
        );
        break;
      case "sudoku":
      case "logic_grid":
        // Skippable on surrender; solved outcomes are proven server-side against stored solutions.
        totalMs += 0;
        break;
    }
  }

  return totalMs;
}

export function hasElapsedMinimumDuration(
  token: GameSessionTokenPayload,
  minimumDurationMs: number,
  nowMs: number = Date.now(),
): boolean {
  return nowMs - token.issuedAtMs >= minimumDurationMs;
}

const inMemoryClaimedNonces = new Map<string, number>();

/** Clears the Vitest in-memory consumed-nonce set (intended for tests only). */
export function clearSessionNoncesForTests(): void {
  inMemoryClaimedNonces.clear();
}

export type NonceClaimStatus = "claimed" | "replayed" | "error";

type SessionNonceRpcClient = Pick<SupabaseClient<Database>, "rpc">;

function pruneInMemoryNonces(nowMs: number): void {
  for (const [nonce, expiresAtMs] of inMemoryClaimedNonces) {
    if (expiresAtMs <= nowMs) {
      inMemoryClaimedNonces.delete(nonce);
    }
  }

  while (inMemoryClaimedNonces.size >= IN_MEMORY_NONCES_MAX_ENTRIES) {
    const oldest = inMemoryClaimedNonces.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    inMemoryClaimedNonces.delete(oldest);
  }
}

type NonceTokenIdentity =
  | GameSessionTokenPayload
  | {
      readonly nonce: string;
      readonly userId: string;
      readonly game: GameKey;
      readonly issuedAtMs: number;
      readonly ttlMs?: number;
    };

/**
 * Atomically claims a session nonce so a finished session token can never be
 * replayed for duplicate XP/progression writes. Fails closed on DB error.
 */
export async function claimSessionNonce(options: {
  readonly client: SessionNonceRpcClient;
  readonly token: NonceTokenIdentity;
  readonly nowMs?: number;
  readonly forceRpc?: boolean;
}): Promise<NonceClaimStatus> {
  const nowMs = options.nowMs ?? Date.now();
  const ttlMs =
    "ttlMs" in options.token && options.token.ttlMs !== undefined
      ? options.token.ttlMs
      : options.token.game === "daily_puzzle" ||
          options.token.game === "word_connections"
        ? LONG_SESSION_TTL_MS
        : STANDALONE_SESSION_TTL_MS;
  const expiresAtMs = options.token.issuedAtMs + ttlMs + NONCE_PRUNE_GRACE_MS;

  if (process.env.VITEST === "true" && !options.forceRpc) {
    pruneInMemoryNonces(nowMs);
    const existing = inMemoryClaimedNonces.get(options.token.nonce);
    if (existing !== undefined && existing > nowMs) {
      return "replayed";
    }
    inMemoryClaimedNonces.set(options.token.nonce, expiresAtMs);
    return "claimed";
  }

  const { data, error } = await options.client.rpc("claim_session_nonce", {
    p_nonce: options.token.nonce,
    p_user_id: options.token.userId,
    p_game: options.token.game,
    p_expires_at: new Date(expiresAtMs).toISOString(),
  });

  if (error || typeof data !== "boolean") {
    logServerError(
      {
        event: "claim_session_nonce_failed",
        details: { game: options.token.game },
      },
      error ?? new Error("Unexpected claim_session_nonce response"),
    );
    return "error";
  }

  return data ? "claimed" : "replayed";
}

/**
 * Releases a previously claimed nonce when recording failed with a transient /
 * retryable server error so the player's legitimate retry button still works.
 */
export async function releaseSessionNonce(options: {
  readonly client: SessionNonceRpcClient;
  readonly token: NonceTokenIdentity;
  readonly forceRpc?: boolean;
}): Promise<void> {
  if (process.env.VITEST === "true" && !options.forceRpc) {
    inMemoryClaimedNonces.delete(options.token.nonce);
    return;
  }

  const { error } = await options.client.rpc("release_session_nonce", {
    p_nonce: options.token.nonce,
    p_user_id: options.token.userId,
  });

  if (error) {
    logServerError(
      {
        event: "release_session_nonce_failed",
        details: { game: options.token.game },
      },
      error,
    );
  }
}
