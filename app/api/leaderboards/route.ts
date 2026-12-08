import { connection } from "next/server";
import { z } from "zod";

import {
  leaderboardQuerySchema,
  leaderboardResponseSchema,
  resolveLeaderboardCategory,
} from "@/lib/api/leaderboards";
import {
  createGameErrorResponse,
  createRateLimitErrorResponse,
  mapRpcErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getCachedLeaderboard } from "@/lib/api/public-cache";
import { getSession } from "@/lib/auth-session";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const leaderboardsRateLimiter = new DistributedRateLimiter("leaderboards", 60, 60_000);

const leaderboardRowSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  value: z.number(),
  achievedAt: z.string().nullable(),
});

/**
 * GET /api/leaderboards?game=&category= (PRD §8): the §5.11 fixed-condition
 * top-20 boards, computed in SQL. Public by design — guests see the board
 * with a sign-in prompt; they never appear on it.
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const session = await getSession();
  const userId = session?.user?.id ?? null;
  const rateLimit = await leaderboardsRateLimiter.consume(
    userId ? `user:${userId}` : `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const query = leaderboardQuerySchema.safeParse({
    game: new URL(request.url).searchParams.get("game") ?? undefined,
    category: new URL(request.url).searchParams.get("category"),
  });

  if (!query.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const category = resolveLeaderboardCategory(query.data.game, query.data.category);

  if (!category.ok) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const weekStart =
    query.data.game === "speed_blitz" || query.data.game === "weekly_xp"
      ? resolveBlitzWeekStart(getRiyadhToday(new Date()))
      : null;

  if (category.category === null) {
    try {
      const cached = await getCachedLeaderboard(query.data.game, weekStart);
      return Response.json(cached, {
        headers: {
          "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
        },
      });
    } catch (error) {
      if (process.env.NODE_ENV !== "test") {
        throw error;
      }
      // Fall back to direct RPC when Next cache store is unavailable in unit tests.
    }
  }

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "get_leaderboard",
    {
      p_game: query.data.game,
      p_category: category.category,
      p_week_start: weekStart,
    },
  );

  if (error) {
    return mapRpcErrorResponse(error);
  }

  if (!Array.isArray(data)) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const rows: { displayName: string; value: number; achievedAt: string }[] = [];

  for (const row of data as unknown[]) {
    const parsed = leaderboardRowSchema.safeParse(row);

    if (!parsed.success || parsed.data.achievedAt === null) {
      return createGameErrorResponse("INTERNAL_ERROR");
    }

    // The user id stays server-side; boards expose only the display name.
    rows.push({
      displayName: parsed.data.displayName,
      value: parsed.data.value,
      achievedAt: parsed.data.achievedAt,
    });
  }

  const response = leaderboardResponseSchema.safeParse({
    game: query.data.game,
    category: category.category,
    rows,
  });

  if (!response.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return Response.json(response.data, {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    },
  });
}
