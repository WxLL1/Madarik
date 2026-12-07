import { z } from "zod";

import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  mapRpcErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { blitzAnswerSchema } from "@/lib/api/game-payloads";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const answerRateLimiter = new DistributedRateLimiter("blitz_answer", 120, 60_000);

/** The per-answer ack the client reconciles its optimistic display with. */
const blitzAckSchema = z.strictObject({
  correct: z.boolean(),
  points: z.number().int().min(0),
  score: z.number().int().min(0),
  combo: z.number().int().min(0),
  max_combo: z.number().int().min(0),
});

/**
 * POST /api/games/speed-blitz/answer — the server validates the answer
 * (issued id, not answered before, within the window, tier matches the live
 * combo), computes correctness, points, and the combo, and acks instantly
 * (PRD §5.16). The client's score display is only ever reconciled to this ack.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await answerRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(blitzAnswerSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "record_blitz_answer",
    {
      p_user: session.userId,
      p_run_id: body.data.run_id,
      p_question_id: body.data.question_id,
      p_answer: body.data.answer,
    },
  );

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const ack = blitzAckSchema.safeParse(data);
  if (!ack.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(ack.data);
}
