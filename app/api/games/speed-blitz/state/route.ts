import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { buildBlitzStateResponse } from "@/lib/api/speed-blitz";
import { getRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const DAY_MS = 24 * 60 * 60 * 1_000;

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

  const client = createSupabaseServiceRoleClient();
  const today = getRiyadhToday(new Date());
  const weekStart = resolveBlitzWeekStart(today);
  const dayStartUtc = getRiyadhMidnight(today);
  const dayEndUtc = new Date(dayStartUtc.getTime() + DAY_MS);

  const [runsTodayResult, weeklyBestResult, progressResult] = await Promise.all([
    client
      .from("blitz_runs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.userId)
      .gte("started_at", dayStartUtc.toISOString())
      .lt("started_at", dayEndUtc.toISOString()),
    client
      .from("blitz_runs")
      .select("score")
      .eq("user_id", session.userId)
      .eq("week_start", weekStart)
      .eq("status", "closed")
      .order("score", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from("game_progress")
      .select("plays, best_score")
      .eq("user_id", session.userId)
      .eq("game", "speed_blitz")
      .maybeSingle(),
  ]);

  if (runsTodayResult.error || weeklyBestResult.error || progressResult.error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const response = buildBlitzStateResponse({
    runsToday: runsTodayResult.count ?? 0,
    weeklyBestRow: weeklyBestResult.data,
    progressRow: progressResult.data,
  });

  return createGameSuccessResponse(response);
}
