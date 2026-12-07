import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { buildNBackStateFromRpc } from "@/lib/api/n-back";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const nbackStateRateLimiter = new DistributedRateLimiter("nback_state", 60, 60_000);

/**
 * GET /api/games/n-back/state (PRD §5.14): returns the signed-in user's
 * unlocked N-Back level (2 or 3), qualifying 2-Back session count toward 3-Back
 * promotion, total plays, and best accuracy score via the single `get_nback_state`
 * RPC. Guests receive 401.
 */
export async function GET(): Promise<Response> {
  return withGameRoute(() => handleGET());
}

async function handleGET(): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await nbackStateRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("get_nback_state", {
    p_user_id: session.userId,
  });

  if (error || data === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const response = buildNBackStateFromRpc(data);
  if (response === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(response);
}
