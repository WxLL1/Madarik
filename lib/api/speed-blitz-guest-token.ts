import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getGameSigningSecret } from "@/lib/api/game-signing-secret";

const guestBlitzTokenPayloadSchema = z
  .strictObject({
    v: z.literal(1),
    nonce: z.uuid().optional(),
    issuedIds: z.array(z.number().int().positive()).min(1),
    answeredIds: z.array(z.number().int().positive()),
    startedAtMs: z.number().int().positive(),
    score: z.number().int().min(0),
    combo: z.number().int().min(0),
    maxCombo: z.number().int().min(0),
    correct: z.number().int().min(0),
    wrong: z.number().int().min(0),
  })
  .refine((data) => data.combo <= data.maxCombo, "Combo cannot exceed maxCombo");

export type GuestBlitzRunTokenPayload = z.infer<typeof guestBlitzTokenPayloadSchema>;

function computeSignature(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`madarik-blitz-guest:${encodedPayload}`)
    .digest("base64url");
}

/**
 * Signs a stateless guest Speed Blitz run state with HMAC-SHA256 so guests can
 * play against the approved DB question bank without DB writes or client-side
 * answers.
 */
export function signGuestBlitzRunToken(
  payload: GuestBlitzRunTokenPayload,
  secret = getGameSigningSecret(),
): string {
  const validated = guestBlitzTokenPayloadSchema.parse(payload);
  const encodedPayload = Buffer.from(JSON.stringify(validated), "utf8").toString(
    "base64url",
  );
  const signature = computeSignature(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies the HMAC-SHA256 signature and validates the token payload shape.
 * Returns null for any tampered, malformed, or corrupted token.
 */
export function verifyGuestBlitzRunToken(
  token: string,
  secret = getGameSigningSecret(),
): GuestBlitzRunTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = computeSignature(encodedPayload, secret);
  const actualBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    const parsed = guestBlitzTokenPayloadSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
