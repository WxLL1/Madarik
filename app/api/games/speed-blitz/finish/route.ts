import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  gameResultSummarySchema,
  mapRpcErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { blitzFinishSchema } from "@/lib/api/game-payloads";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { safeRevalidateLeaderboard } from "@/lib/api/public-cache";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const finishRateLimiter = new DistributedRateLimiter("blitz_finish", 20, 60_000);

const blitzRunSummarySchema = z.strictObject({
  run_id: z.string().uuid(),
  score: z.number().int().min(0),
  max_combo: z.number().int().min(0),
  correct: z.number().int().min(0),
  wrong: z.number().int().min(0),
  progression: gameResultSummarySchema,
});

/**
 * POST /api/games/speed-blitz/finish — closes the run; the final progression
 * (XP, challenge, achievements) flows through close_blitz_run →
 * record_game_result, all server-recomputed from the validated answers.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await finishRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(blitzFinishSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "close_blitz_run",
    {
      p_user: session.userId,
      p_run_id: body.data.run_id,
    },
  );

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const summary = blitzRunSummarySchema.safeParse(data);
  if (!summary.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  safeRevalidateLeaderboard();
  return createGameSuccessResponse({
    run: {
      runId: summary.data.run_id,
      score: summary.data.score,
      maxCombo: summary.data.max_combo,
      correct: summary.data.correct,
      wrong: summary.data.wrong,
    },
    progression: summary.data.progression,
  });
}
