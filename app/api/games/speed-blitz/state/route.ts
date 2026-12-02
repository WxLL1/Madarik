import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { fetchBlitzStateForUser } from "@/lib/api/user-state-server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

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
