import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getGameSigningSecret } from "@/lib/api/game-signing-secret";
import { civilDateSchema } from "@/lib/game/civil-date-schema";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { GAME_KEYS, type GameKey } from "@/lib/progression/daily-challenges";

export const GUEST_CLAIM_TTL_MS = 15 * 60 * 1_000;
export const GUEST_START_TTL_MS = 2 * 60 * 60 * 1_000;

const GUEST_START_DOMAIN = "madarik-guest-start";
const GUEST_CLAIM_DOMAIN = "madarik-guest-claim";
const CLOCK_SKEW_TOLERANCE_MS = 5_000;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const guestStartTokenPayloadSchema = z.strictObject({
  v: z.literal(1),
  nonce: z.uuid(),
  game: z.enum(GAME_KEYS),
  issuedAtMs: z.number().int().positive(),
  puzzleId: z.uuid().optional(),
  logicPuzzleId: z.number().int().positive().optional(),
  day: civilDateSchema.optional(),
});

export type GuestStartTokenPayload = z.infer<typeof guestStartTokenPayloadSchema>;

const blitzClaimDetailsSchema = z.strictObject({
  issuedIds: z.array(z.number().int().positive()).min(1),
  answeredIds: z.array(z.number().int().positive()),
  startedAtMs: z.number().int().positive(),
  maxCombo: z.number().int().min(0),
  correct: z.number().int().min(0),
  wrong: z.number().int().min(0),
});

export type GuestBlitzClaimDetails = z.infer<typeof blitzClaimDetailsSchema>;

const guestClaimTokenPayloadSchema = z.strictObject({
  v: z.literal(1),
  nonce: z.uuid(),
  game: z.enum(GAME_KEYS),
  issuedAtMs: z.number().int().positive(),
  mode: z.string().min(1).max(32).nullable(),
  score: z.number().int().min(0),
  payload: z.unknown(),
  platformDay: civilDateSchema.optional(),
  blitzRun: blitzClaimDetailsSchema.optional(),
});

export type GuestClaimTokenPayload = z.infer<typeof guestClaimTokenPayloadSchema>;

export type GuestTokenVerifyResult<T> =
  | { readonly ok: true; readonly payload: T }
  | { readonly ok: false; readonly reason: "invalid" | "expired" | "mismatch" };

function signEncoded(domain: string, encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${domain}:${encodedPayload}`)
    .digest("base64url");
}

function signaturesMatch(expected: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  return (
    expectedBuf.length === providedBuf.length &&
    timingSafeEqual(expectedBuf, providedBuf)
  );
}

function signToken<T>(
  domain: string,
  payload: T,
  secret = getGameSigningSecret(),
): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signEncoded(domain, encoded, secret);
  return `${encoded}.${signature}`;
}

function decodeAndVerifyToken<T>(
  token: string,
  domain: string,
  schema: z.ZodType<T>,
  secret = getGameSigningSecret(),
): T | null {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
    return null;
  }

  const encoded = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (
    !encoded ||
    !signature ||
    !BASE64URL_PATTERN.test(encoded) ||
    !BASE64URL_PATTERN.test(signature)
  ) {
    return null;
  }

  const expected = signEncoded(domain, encoded, secret);
  if (!signaturesMatch(expected, signature)) {
    return null;
  }

  try {
    const raw: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    const parsed = schema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface CreateGuestStartTokenInput {
  readonly game: GameKey;
  readonly puzzleId?: string;
  readonly logicPuzzleId?: number;
  readonly day?: CivilDate;
  readonly nonce?: string;
  readonly nowMs?: number;
  readonly secret?: string;
}

export function createGuestStartToken(input: CreateGuestStartTokenInput): string {
  const validated = guestStartTokenPayloadSchema.parse({
    v: 1,
    nonce: input.nonce ?? randomUUID(),
    game: input.game,
    issuedAtMs: Math.trunc(input.nowMs ?? Date.now()),
    ...(input.puzzleId !== undefined ? { puzzleId: input.puzzleId } : {}),
    ...(input.logicPuzzleId !== undefined
      ? { logicPuzzleId: input.logicPuzzleId }
      : {}),
    ...(input.day !== undefined ? { day: input.day } : {}),
  });

  return signToken(GUEST_START_DOMAIN, validated, input.secret);
}

export interface VerifyGuestStartTokenOptions {
  readonly expectedGame?: GameKey;
  readonly expectedPuzzleId?: string;
  readonly expectedLogicPuzzleId?: number;
  readonly expectedDay?: CivilDate;
  readonly maxAgeMs?: number;
  readonly nowMs?: number;
  readonly secret?: string;
}

export function verifyGuestStartToken(
  token: string,
  options: VerifyGuestStartTokenOptions = {},
): GuestTokenVerifyResult<GuestStartTokenPayload> {
  const payload = decodeAndVerifyToken(
    token,
    GUEST_START_DOMAIN,
    guestStartTokenPayloadSchema,
    options.secret,
  );
  if (payload === null) {
    return { ok: false, reason: "invalid" };
  }

  if (options.expectedGame !== undefined && payload.game !== options.expectedGame) {
    return { ok: false, reason: "mismatch" };
  }
  if (
    options.expectedPuzzleId !== undefined &&
    payload.puzzleId !== options.expectedPuzzleId
  ) {
    return { ok: false, reason: "mismatch" };
  }
  if (
    options.expectedLogicPuzzleId !== undefined &&
    payload.logicPuzzleId !== options.expectedLogicPuzzleId
  ) {
    return { ok: false, reason: "mismatch" };
  }
  if (options.expectedDay !== undefined && payload.day !== options.expectedDay) {
    return { ok: false, reason: "mismatch" };
  }

  const nowMs = options.nowMs ?? Date.now();
  const maxAgeMs = options.maxAgeMs ?? GUEST_START_TTL_MS;
  if (nowMs < payload.issuedAtMs - CLOCK_SKEW_TOLERANCE_MS) {
    return { ok: false, reason: "invalid" };
  }
  if (nowMs - payload.issuedAtMs > maxAgeMs) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload };
}

export interface CreateGuestClaimTokenInput {
  readonly nonce: string;
  readonly game: GameKey;
  readonly mode: string | null;
  readonly score: number;
  readonly payload: unknown;
  readonly platformDay?: CivilDate;
  readonly blitzRun?: GuestBlitzClaimDetails;
  readonly nowMs?: number;
  readonly secret?: string;
}

export function createGuestClaimToken(input: CreateGuestClaimTokenInput): string {
  const validated = guestClaimTokenPayloadSchema.parse({
    v: 1,
    nonce: input.nonce,
    game: input.game,
    issuedAtMs: Math.trunc(input.nowMs ?? Date.now()),
    mode: input.mode,
    score: input.score,
    payload: input.payload,
    ...(input.platformDay !== undefined ? { platformDay: input.platformDay } : {}),
    ...(input.blitzRun !== undefined ? { blitzRun: input.blitzRun } : {}),
  });

  return signToken(GUEST_CLAIM_DOMAIN, validated, input.secret);
}

export interface VerifyGuestClaimTokenOptions {
  readonly expectedGame?: GameKey;
  readonly maxAgeMs?: number;
  readonly nowMs?: number;
  readonly secret?: string;
}

export function verifyGuestClaimToken(
  token: string,
  options: VerifyGuestClaimTokenOptions = {},
): GuestTokenVerifyResult<GuestClaimTokenPayload> {
  const payload = decodeAndVerifyToken(
    token,
    GUEST_CLAIM_DOMAIN,
    guestClaimTokenPayloadSchema,
    options.secret,
  );
  if (payload === null) {
    return { ok: false, reason: "invalid" };
  }

  if (options.expectedGame !== undefined && payload.game !== options.expectedGame) {
    return { ok: false, reason: "mismatch" };
  }

  const nowMs = options.nowMs ?? Date.now();
  const maxAgeMs = options.maxAgeMs ?? GUEST_CLAIM_TTL_MS;
  if (nowMs < payload.issuedAtMs - CLOCK_SKEW_TOLERANCE_MS) {
    return { ok: false, reason: "invalid" };
  }
  if (nowMs - payload.issuedAtMs > maxAgeMs) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload };
}
