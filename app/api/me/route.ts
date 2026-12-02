import { connection } from "next/server";
import { z } from "zod";

import {
  buildMeResponse,
  meAchievementCatalogRowSchema,
  meProfileRowSchema,
  meProgressRowSchema,
  meStatsRowSchema,
  meUnlockedAchievementRowSchema,
} from "@/lib/api/me";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const meSummaryRpcSchema = z.strictObject({
  profile: meProfileRowSchema.nullable(),
  stats: meStatsRowSchema.nullable(),
  progress: z.array(meProgressRowSchema),
  achievements: z.array(meAchievementCatalogRowSchema),
  unlocked: z.array(meUnlockedAchievementRowSchema),
  challenge_completed: z.boolean(),
});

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

  const today = getRiyadhToday(new Date());
  const client = createSupabaseServiceRoleClient();

  const { data, error } = await client.rpc("get_me_summary", {
    p_user: session.userId,
    p_today: today,
  });

  if (error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const parsed = meSummaryRpcSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const response = buildMeResponse({
    today,
    profile: parsed.data.profile,
    stats: parsed.data.stats,
    progress: parsed.data.progress,
    achievementCatalog: parsed.data.achievements,
    unlockedAchievements: parsed.data.unlocked,
    challengeCompleted: parsed.data.challenge_completed,
  });

  return createGameSuccessResponse(response);
}
