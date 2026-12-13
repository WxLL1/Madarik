import { randomUUID } from "node:crypto";
import { z } from "zod";

import { loadBlitzDuelQuestions } from "@/lib/api/friend-challenges-server";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import type { DrawnBlitzQuestion } from "@/lib/api/speed-blitz-bank";
import { drawApprovedBlitzQuestions } from "@/lib/api/speed-blitz-bank";
import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import { friendChallengeCodeSchema } from "@/lib/game/friend-challenge";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const BLITZ_GUEST_START_LIMIT = 10;
const guestStartRateLimiter = new DistributedRateLimiter(
  "blitz_guest_start",
  BLITZ_GUEST_START_LIMIT,
  60_000,
);

const guestStartBodySchema = z.strictObject({
  challengeCode: friendChallengeCodeSchema.optional(),
});

async function parseOptionalChallengeCode(
  request: Request,
): Promise<
  | { readonly ok: true; readonly challengeCode?: string }
  | { readonly ok: false; readonly response: Response }
> {
  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }
  if (rawText.trim().length === 0) {
    return { ok: true };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }
  const parsed = guestStartBodySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }
  return { ok: true, challengeCode: parsed.data.challengeCode };
}

/**
 * POST /api/games/speed-blitz/guest/start — allows guests to play Speed Blitz
 * instantly from the approved DB bank with zero DB writes and zero leaked
 * answers/metadata (PRD §5.6, §8). Supports optional `challengeCode` for E9.1
 * Async Friend Duels.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const rateLimit = await guestStartRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const optionalBody = await parseOptionalChallengeCode(request);
  if (!optionalBody.ok) {
    return optionalBody.response;
  }

  const client = createSupabaseServiceRoleClient();
  let questions: readonly DrawnBlitzQuestion[] = [];

  if (optionalBody.challengeCode !== undefined) {
    const duelQuestions = await loadBlitzDuelQuestions({
      client,
      code: optionalBody.challengeCode,
    });
    if (!duelQuestions.ok) {
      return createGameErrorResponse(duelQuestions.code);
    }
    questions = duelQuestions.questions;
  } else {
    const drawn = await drawApprovedBlitzQuestions(client);
    if (!drawn.ok) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }
    questions = drawn.questions;
  }

  const guestToken = signGuestBlitzRunToken({
    v: 1,
    nonce: randomUUID(),
    issuedIds: questions.map((question) => question.id),
    answeredIds: [],
    startedAtMs: Date.now(),
    score: 0,
    combo: 0,
    maxCombo: 0,
    correct: 0,
    wrong: 0,
  });

  return createGameSuccessResponse({
    guest_token: guestToken,
    questions,
  });
}
