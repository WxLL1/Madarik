import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { buildNBackStateResponse } from "@/lib/api/n-back";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

/**
 * GET /api/games/n-back/state (PRD §5.14): returns the signed-in user's
 * unlocked N-Back level (2 or 3), qualifying 2-Back session count toward 3-Back
 * promotion, total plays, and best accuracy score. Guests receive 401.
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

  const [progressResult, twoBackResults] = await Promise.all([
    client
      .from("game_progress")
      .select("plays, best_score, unlocked")
      .eq("user_id", session.userId)
      .eq("game", "n_back")
      .maybeSingle(),
    client
      .from("game_results")
      .select("payload")
      .eq("user_id", session.userId)
      .eq("game", "n_back")
      .eq("mode", "2"),
  ]);

  if (progressResult.error || twoBackResults.error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const response = buildNBackStateResponse({
    progressRow: progressResult.data,
    twoBackRows: twoBackResults.data ?? [],
  });

  return createGameSuccessResponse(response);
}
