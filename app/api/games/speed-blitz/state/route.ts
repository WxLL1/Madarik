import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { fetchBlitzStateForUser } from "@/lib/api/user-state-server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const blitzStateRateLimiter = new DistributedRateLimiter("blitz_state", 60, 60_000);

/**
 * GET /api/games/speed-blitz/state (PRD §5.16): returns the signed-in user's
 * daily run usage (out of 12), current Riyadh week's best closed score, and
 * all-time personal best score + play count. Guests receive 401.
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

  const rateLimit = await blitzStateRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const today = getRiyadhToday(new Date());
  const response = await fetchBlitzStateForUser(
    createSupabaseServiceRoleClient(),
    session.userId,
    today,
  );

  if (response === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(response);
}
