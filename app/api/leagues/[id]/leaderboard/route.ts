import { connection } from "next/server";
import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  mapRpcErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { leagueLeaderboardsResponseSchema } from "@/lib/leagues/leagues";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const leagueIdSchema = z.uuid();
const leagueBoardLimiter = new DistributedRateLimiter("leagues_board", 60, 60_000);

/**
 * GET /api/leagues/[id]/leaderboard — returns weekly Speed Blitz and today's
 * Daily Puzzle member rankings for a private league after verifying membership.
 */
export async function GET(
  _request: Request,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<Response> {
  return withGameRoute(
    () => handleGET(context),
    "/api/leagues/[id]/leaderboard",
  );
}

async function handleGET(context: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await leagueBoardLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const { id } = await context.params;
  const parsedId = leagueIdSchema.safeParse(id);
  if (!parsedId.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const today = getRiyadhToday(new Date());
  const weekStart = resolveBlitzWeekStart(today);
  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("get_league_leaderboards", {
    p_user_id: session.userId,
    p_league_id: parsedId.data,
    p_today: today,
    p_week_start: weekStart,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = leagueLeaderboardsResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
