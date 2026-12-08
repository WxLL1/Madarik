import { randomUUID } from "node:crypto";
import { z } from "zod";

import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  blitzGuestAnswerRequestSchema,
  blitzGuestAnswerResponseSchema,
} from "@/lib/api/speed-blitz";
import {
  signGuestBlitzRunToken,
  verifyGuestBlitzRunToken,
} from "@/lib/api/speed-blitz-guest-token";
import {
  applyBlitzAnswer,
  BLITZ_CLOSE_GRACE_MS,
  BLITZ_RUN_DURATION_MS,
  getBlitzTierForCombo,
  type BlitzTier,
} from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const guestAnswerRateLimiter = new DistributedRateLimiter(
  "blitz_guest_answer",
  120,
  60_000,
);

const answerRowSchema = z.strictObject({
  id: z.number().int().positive(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  answer: z.string().min(1),
});

/**
 * POST /api/games/speed-blitz/guest/answer — validates a guest's answer
 * against the approved bank using the HMAC-signed run token without writing any
 * rows to the database.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const rateLimit = await guestAnswerRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(blitzGuestAnswerRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const tokenState = verifyGuestBlitzRunToken(body.data.guest_token);
  if (tokenState === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (
    Date.now() >
    tokenState.startedAtMs + BLITZ_RUN_DURATION_MS + BLITZ_CLOSE_GRACE_MS
  ) {
    return createGameErrorResponse("WINDOW_CLOSED");
  }

  const { question_id: questionId, answer } = body.data;
  if (!tokenState.issuedIds.includes(questionId)) {
    return createGameErrorResponse("QUESTION_NOT_ISSUED");
  }
  if (tokenState.answeredIds.includes(questionId)) {
    return createGameErrorResponse("ALREADY_ANSWERED");
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client
    .from("blitz_questions")
    .select("id, tier, answer")
    .eq("id", questionId)
    .eq("status", "approved")
    .maybeSingle();

  if (error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const parsedRow = answerRowSchema.safeParse(data);
  if (!parsedRow.success) {
    return createGameErrorResponse("QUESTION_NOT_ISSUED");
  }

  const expectedTier = getBlitzTierForCombo(tokenState.combo);
  if (parsedRow.data.tier !== expectedTier) {
    return createGameErrorResponse("TIER_MISMATCH");
  }

  const isCorrect = answer === parsedRow.data.answer;
  const nextRun = applyBlitzAnswer(
    {
      score: tokenState.score,
      combo: tokenState.combo,
      maxCombo: tokenState.maxCombo,
      correct: tokenState.correct,
      wrong: tokenState.wrong,
    },
    isCorrect,
    parsedRow.data.tier as BlitzTier,
  );
  const points = nextRun.score - tokenState.score;

  const nextToken = signGuestBlitzRunToken({
    v: 1,
    nonce: tokenState.nonce ?? randomUUID(),
    issuedIds: tokenState.issuedIds,
    answeredIds: [...tokenState.answeredIds, questionId],
    startedAtMs: tokenState.startedAtMs,
    score: nextRun.score,
    combo: nextRun.combo,
    maxCombo: nextRun.maxCombo,
    correct: nextRun.correct,
    wrong: nextRun.wrong,
  });

  const payload = blitzGuestAnswerResponseSchema.parse({
    correct: isCorrect,
    points,
    score: nextRun.score,
    combo: nextRun.combo,
    max_combo: nextRun.maxCombo,
    guest_token: nextToken,
  });

  return createGameSuccessResponse(payload);
}
