import { connection } from "next/server";

import {
  buildDailyStateResponse,
  type DailyStateResponse,
} from "@/lib/api/daily-state";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

/**
 * GET /api/games/daily/state (PRD §5.1): the signed-in user's day as the
 * database holds it — today's stored result (status, guesses, mistakes, time)
 * and today's in-progress draft. The server's own Asia/Riyadh date governs;
 * guests receive an honest 401 and nothing is fabricated.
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

  const today = getRiyadhToday(new Date());
  const client = createSupabaseServiceRoleClient();

  const [resultRow, draftRow] = await Promise.all([
    client
      .from("game_results")
      .select("payload")
      .eq("user_id", session.userId)
      .eq("game", "daily_connections")
      .eq("platform_day", today)
      .maybeSingle(),
    client
      .from("daily_drafts")
      .select("platform_day, draft")
      .eq("user_id", session.userId)
      .maybeSingle(),
  ]);

  if (resultRow.error || draftRow.error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const response: DailyStateResponse = buildDailyStateResponse({
    today,
    resultRow: resultRow.data,
    draftRow: draftRow.data,
  });

  return createGameSuccessResponse(response);
}
