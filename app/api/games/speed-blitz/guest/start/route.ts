import { randomUUID } from "node:crypto";

import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { drawApprovedBlitzQuestions } from "@/lib/api/speed-blitz-bank";
import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const BLITZ_GUEST_START_LIMIT = 10;
const guestStartRateLimiter = new DistributedRateLimiter(
  "blitz_guest_start",
  BLITZ_GUEST_START_LIMIT,
  60_000,
);

/**
 * POST /api/games/speed-blitz/guest/start — allows guests to play Speed Blitz
 * instantly from the approved DB bank with zero DB writes and zero leaked
 * answers/metadata (PRD §5.6, §8).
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

  const client = createSupabaseServiceRoleClient();
  const drawn = await drawApprovedBlitzQuestions(client);
  if (!drawn.ok) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const guestToken = signGuestBlitzRunToken({
    v: 1,
    nonce: randomUUID(),
    issuedIds: drawn.questions.map((question) => question.id),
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
    questions: drawn.questions,
  });
}
