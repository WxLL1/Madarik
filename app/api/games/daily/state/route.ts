import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { fetchDailyStateForUser } from "@/lib/api/user-state-server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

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
