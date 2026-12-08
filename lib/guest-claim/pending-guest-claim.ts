"use client";

import { z } from "zod";

import { GAME_KEYS, type GameKey } from "@/lib/progression/daily-challenges";

/**
 * Ephemeral guest run claim envelope stored strictly in `window.sessionStorage`
 * (never `localStorage`, honoring PRD §6) across the OAuth sign-in redirect
 * (E3.2). Automatically expires after 15 minutes matching server validation.
 */
export const PENDING_GUEST_CLAIM_STORAGE_KEY = "madarik:v1:pending-guest-claim";
export const PENDING_GUEST_CLAIM_TTL_MS = 15 * 60 * 1_000;

export const pendingGuestClaimProofSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("claim_token"),
    claim_token: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal("speed_blitz"),
    guest_token: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal("sudoku"),
    challenge_token: z.string().min(1),
    solution: z.unknown(),
  }),
]);

export const pendingGuestClaimSchema = z.strictObject({
  v: z.literal(1),
  game: z.enum(GAME_KEYS),
  proof: pendingGuestClaimProofSchema,
  createdAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
});

export type PendingGuestClaimProof = z.infer<typeof pendingGuestClaimProofSchema>;
export type PendingGuestClaim = z.infer<typeof pendingGuestClaimSchema>;

export interface GuestClaimStorageOptions {
  readonly getSessionStorage?: () => Storage | undefined;
  readonly nowMs?: number;
}

function defaultGetSessionStorage(): Storage | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function createPendingGuestClaim(input: {
  readonly game: GameKey;
  readonly proof: PendingGuestClaimProof;
  readonly nowMs?: number;
  readonly expiresAtMs?: number;
}): PendingGuestClaim {
  const createdAtMs = Math.trunc(input.nowMs ?? Date.now());
  const expiresAtMs = Math.trunc(
    input.expiresAtMs ?? createdAtMs + PENDING_GUEST_CLAIM_TTL_MS,
  );
  return pendingGuestClaimSchema.parse({
    v: 1,
    game: input.game,
    proof: input.proof,
    createdAtMs,
    expiresAtMs,
  });
}

export function savePendingGuestClaim(
  claim: PendingGuestClaim,
  { getSessionStorage = defaultGetSessionStorage }: GuestClaimStorageOptions = {},
): boolean {
  const parsed = pendingGuestClaimSchema.safeParse(claim);
  if (!parsed.success) {
    return false;
  }

  const storage = getSessionStorage();
  if (storage === undefined) {
    return false;
  }

  try {
    storage.setItem(PENDING_GUEST_CLAIM_STORAGE_KEY, JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}

export type ReadPendingGuestClaimOutcome =
  | { readonly status: "none" }
  | { readonly status: "expired" }
  | { readonly status: "ready"; readonly claim: PendingGuestClaim };

export function readPendingGuestClaim({
  getSessionStorage = defaultGetSessionStorage,
  nowMs = Date.now(),
}: GuestClaimStorageOptions = {}): ReadPendingGuestClaimOutcome {
  const storage = getSessionStorage();
  if (storage === undefined) {
    return { status: "none" };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(PENDING_GUEST_CLAIM_STORAGE_KEY);
  } catch {
    return { status: "none" };
  }

  if (raw === null) {
    return { status: "none" };
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = pendingGuestClaimSchema.safeParse(parsedJson);
    if (!parsed.success) {
      storage.removeItem(PENDING_GUEST_CLAIM_STORAGE_KEY);
      return { status: "none" };
    }

    if (nowMs > parsed.data.expiresAtMs) {
      storage.removeItem(PENDING_GUEST_CLAIM_STORAGE_KEY);
      return { status: "expired" };
    }

    return { status: "ready", claim: parsed.data };
  } catch {
    try {
      storage.removeItem(PENDING_GUEST_CLAIM_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup failures.
    }
    return { status: "none" };
  }
}

export function clearPendingGuestClaim({
  getSessionStorage = defaultGetSessionStorage,
}: GuestClaimStorageOptions = {}): void {
  const storage = getSessionStorage();
  if (storage === undefined) {
    return;
  }

  try {
    storage.removeItem(PENDING_GUEST_CLAIM_STORAGE_KEY);
  } catch {
    // Ignore private-browsing removal errors.
  }
}
