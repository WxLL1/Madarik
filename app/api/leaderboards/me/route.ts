import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  mapRpcErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { leaderboardMeResponseSchema } from "@/lib/api/leaderboards";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const leaderboardsMeRateLimiter = new DistributedRateLimiter(
  "leaderboards-me",
  60,
  60_000,
);

/**
 * GET /api/leaderboards/me (GR-05a): session-guarded caller rank and Top-20
 * self-row index across every leaderboard, leaving public GET /api/leaderboards
 * fully shared-cached while avoiding display-name highlighting collisions.
 */
export async function GET(): Promise<Response> {
  return withGameRoute(() => handleGET(), "/api/leaderboards/me");
}

async function handleGET(): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await leaderboardsMeRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const weekStart = resolveBlitzWeekStart(getRiyadhToday(new Date()));
  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "get_leaderboards_me",
    {
      p_user: session.userId,
      p_week_start: weekStart,
    },
  );

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = leaderboardMeResponseSchema.safeParse({ boards: data });
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
