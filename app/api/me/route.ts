import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { fetchMeSummaryForUser } from "@/lib/api/user-state-server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const meRateLimiter = new DistributedRateLimiter("me", 60, 60_000);

/**
 * GET /api/me (PRD §8): the signed-in user's profile, XP, rank, streak,
 * per-game progress, achievements, and today's daily challenge state — read
 * in a single RPC round-trip from the database, never fabricated for guests.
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

  const rateLimit = await meRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const today = getRiyadhToday(new Date());
  const response = await fetchMeSummaryForUser(
    createSupabaseServiceRoleClient(),
    session.userId,
    today,
  );

  if (response === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(response);
}
