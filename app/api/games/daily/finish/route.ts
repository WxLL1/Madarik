import {
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import { dailyFinishSchema } from "@/lib/api/game-payloads";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

/**
 * POST /api/games/daily/finish (PRD §5.1): the atomic record_game_result rpc
 * stores the finished day (status, guesses, mistakes, time), awards XP within
 * the daily cap, and makes the day final — the partial unique index plus the
 * rpc's DAILY_RESULT_EXISTS guard enforce one attempt per day server-side.
 * The stored result carries the guess rows, so already-played, share, and
 * restore all read from the database. The day's draft is inert afterwards;
 * its cleanup is best-effort.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const body = await parseGameBody(dailyFinishSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "daily_connections",
    mode: null,
    payload: body.data,
    score: 0,
  });
  if (!result.ok) {
    return result.response;
  }

  await createSupabaseServiceRoleClient()
    .from("daily_drafts")
    .delete()
    .eq("user_id", session.userId)
    .eq("platform_day", getRiyadhToday(new Date()));

  return createGameSuccessResponse(result.data);
}
