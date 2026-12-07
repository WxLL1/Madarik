import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { fetchDailyStateForUser } from "@/lib/api/user-state-server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const dailyStateRateLimiter = new DistributedRateLimiter("daily_state", 60, 60_000);

/**
 * GET /api/games/daily/state (PRD §5.1): the signed-in user's day as the
 * database holds it — today's stored result and today's in-progress draft.
 * Guests receive an honest 401 and nothing is fabricated.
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

  const rateLimit = await dailyStateRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const today = getRiyadhToday(new Date());
  const response = await fetchDailyStateForUser(
    createSupabaseServiceRoleClient(),
    session.userId,
    today,
  );

  if (response === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(response);
}
