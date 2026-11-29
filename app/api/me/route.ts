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

const challengeCompletionRowSchema = z.strictObject({
  challenge_date: z.string(),
});

/**
 * GET /api/me (PRD §8): the signed-in user's profile, XP, rank, streak,
 * per-game progress, achievements, and today's daily challenge state — read
 * from the database, never fabricated for guests.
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

  const [profile, stats, progress, catalog, unlocked, challenge] = await Promise.all([
    client
      .from("profiles")
      .select("display_name, timezone")
      .eq("id", session.userId)
      .maybeSingle(),
    client
      .from("user_stats")
      .select(
        "total_xp, xp_today, xp_day, current_streak, best_streak, streak_last_day",
      )
      .eq("user_id", session.userId)
      .maybeSingle(),
    client
      .from("game_progress")
      .select("game, best_level, best_score, best_length, solves, plays, unlocked")
      .eq("user_id", session.userId),
    client.from("achievements").select("key, title, description"),
    client
      .from("user_achievements")
      .select("achievement_key, unlocked_at")
      .eq("user_id", session.userId),
    client
      .from("daily_challenge_completions")
      .select("challenge_date")
      .eq("user_id", session.userId)
      .eq("challenge_date", today)
      .maybeSingle(),
  ]);

  if (
    profile.error ||
    stats.error ||
    progress.error ||
    catalog.error ||
    unlocked.error ||
    challenge.error
  ) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const profileRow =
    profile.data === null ? null : meProfileRowSchema.safeParse(profile.data);
  const statsRow = stats.data === null ? null : meStatsRowSchema.safeParse(stats.data);

  if (
    (profile.data !== null && !profileRow?.success) ||
    (stats.data !== null && !statsRow?.success)
  ) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const progressRows = (progress.data ?? []).flatMap((row) => {
    const parsed = meProgressRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });

  const achievementRows = (catalog.data ?? []).flatMap((row) => {
    const parsed = meAchievementCatalogRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });

  const unlockedRows = (unlocked.data ?? []).flatMap((row) => {
    const parsed = meUnlockedAchievementRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });

  const challengeRow =
    challenge.data === null
      ? null
      : challengeCompletionRowSchema.safeParse(challenge.data);

  const response = buildMeResponse({
    today,
    profile: profileRow?.success === true ? profileRow.data : null,
    stats: statsRow?.success === true ? statsRow.data : null,
    progress: progressRows,
    achievementCatalog: achievementRows,
    unlockedAchievements: unlockedRows,
    challengeCompleted:
      challengeRow?.success === true && challengeRow.data.challenge_date === today,
  });

  return createGameSuccessResponse(response);
}
