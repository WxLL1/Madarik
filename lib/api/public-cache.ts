import "server-only";

import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { z } from "zod";

import { buildDailyBundle } from "@/lib/api/daily-server";
import {
  leaderboardResponseSchema,
  type LeaderboardGame,
  type LeaderboardResponse,
} from "@/lib/api/leaderboards";
import { meAchievementCatalogRowSchema } from "@/lib/api/me";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import {
  createSupabaseReadClient,
  createSupabaseServiceRoleClient,
} from "@/lib/supabase.server";

const leaderboardRowSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  value: z.number(),
  achievedAt: z.string().nullable(),
});

/**
 * Caches today's deterministic daily bundle keyed by `(puzzleDate, number)`.
 * Throws on failure so missing/unpublished puzzles are never cached.
 */
export async function getCachedDailyBundle(
  puzzleDate: CivilDate,
  number: number,
): Promise<DailyBundlePayload> {
  "use cache";
  cacheLife({ revalidate: 3600, expire: 86400 });
  cacheTag("daily-puzzle", `daily-puzzle:${puzzleDate}`);

  const built = await buildDailyBundle({
    client: createSupabaseReadClient(),
    puzzleDate,
    number,
  });

  if (!built.ok) {
    throw new Error(`Daily bundle unavailable: ${built.code}`);
  }

  return built.bundle;
}

/**
 * Caches public top-20 leaderboard reads for 30 s, tagged so mutations can
 * trigger stale-while-revalidate refresh on score writes.
 */
export async function getCachedLeaderboard(
  game: LeaderboardGame,
  weekStart: CivilDate | null,
): Promise<LeaderboardResponse> {
  "use cache";
  cacheLife({ revalidate: 30, expire: 300 });
  cacheTag("leaderboard", `leaderboard:${game}`);

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "get_leaderboard",
    {
      p_game: game,
      p_category: null,
      p_week_start: weekStart,
    },
  );

  if (error || !Array.isArray(data)) {
    throw new Error("Leaderboard query failed");
  }

  const rows: { displayName: string; value: number; achievedAt: string }[] = [];
  for (const row of data as unknown[]) {
    const parsed = leaderboardRowSchema.safeParse(row);
    if (!parsed.success || parsed.data.achievedAt === null) {
      throw new Error("Leaderboard row shape invalid");
    }
    rows.push({
      displayName: parsed.data.displayName,
      value: parsed.data.value,
      achievedAt: parsed.data.achievedAt,
    });
  }

  return leaderboardResponseSchema.parse({
    game,
    category: null,
    rows,
  });
}

/**
 * Caches the static achievements catalog so /api/me avoids re-reading it on
 * every user request.
 */
export async function getCachedAchievementsCatalog() {
  "use cache";
  cacheLife("hours");
  cacheTag("achievements-catalog");

  const { data, error } = await createSupabaseServiceRoleClient()
    .from("achievements")
    .select("key, title, description");

  if (error) {
    throw new Error("Achievements catalog query failed");
  }

  return (data ?? []).flatMap((row) => {
    const parsed = meAchievementCatalogRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Best-effort tag invalidation after a score write; safe outside Next runtime. */
export function safeRevalidateLeaderboard(game?: LeaderboardGame): void {
  try {
    revalidateTag("leaderboard", "max");
    if (game !== undefined) {
      revalidateTag(`leaderboard:${game}`, "max");
    }
  } catch {
    // Route unit tests invoke handlers outside a Next.js cache store.
  }
}
