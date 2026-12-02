import "server-only";

import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { z } from "zod";

import { buildDailyBundle } from "@/lib/api/daily-server";
import {
  leaderboardResponseSchema,
  type LeaderboardGame,
  type LeaderboardResponse,
} from "@/lib/api/leaderboards";
import {
  logicCatalogItemSchema,
  logicNextPuzzleSchema,
  type LogicCatalogItem,
  type LogicNextPuzzle,
} from "@/lib/api/logic";
import { meAchievementCatalogRowSchema } from "@/lib/api/me";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { puzzleSchema, type Puzzle } from "@/lib/game/schemas";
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

/**
 * Caches the approved Logic Grid catalog metadata (`id, size, title`) across
 * requests so /logic-grid and `?id=N` switches avoid repeated RPC scans.
 */
export async function getCachedLogicBaseCatalog(): Promise<LogicCatalogItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("logic-puzzles");

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "get_logic_catalog",
    { p_user_id: null },
  );

  if (error || !Array.isArray(data)) {
    throw new Error("Logic catalog query failed");
  }

  return data
    .flatMap((row) => {
      const parsed = logicCatalogItemSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .sort((left, right) => left.size - right.size || left.id - right.id);
}

/**
 * Caches one approved Logic Grid puzzle payload (without `solution`) so
 * selecting a puzzle from the picker resolves immediately from server cache.
 */
export async function getCachedLogicPuzzleById(
  puzzleId: number,
): Promise<LogicNextPuzzle | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("logic-puzzles", `logic-puzzle:${puzzleId}`);

  const { data, error } = await createSupabaseServiceRoleClient()
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("id", puzzleId)
    .eq("status", "approved")
    .maybeSingle();

  if (error) {
    throw new Error("Logic puzzle query failed");
  }

  if (data === null) {
    return null;
  }

  const parsed = logicNextPuzzleSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

const wcEligibleRowSchema = z.strictObject({
  id: z.uuid(),
  payload: puzzleSchema,
});

/**
 * Caches the eligible Word Connections puzzle pool for a given Riyadh civil day
 * (`usage = 'bank'` or past `publish_date < today`), never leaking today's or
 * future daily puzzles.
 */
export async function getCachedWordConnectionsPool(
  today: CivilDate,
): Promise<ReadonlyArray<{ readonly id: string; readonly payload: Puzzle }>> {
  "use cache";
  cacheLife({ revalidate: 3600, expire: 86400 });
  cacheTag("word-connections", `word-connections:${today}`);

  const { data, error } = await createSupabaseReadClient()
    .from("puzzles")
    .select("id, payload")
    .eq("type", "word_connections")
    .eq("status", "approved")
    .or(`usage.eq.bank,and(usage.eq.daily,publish_date.lt.${today})`);

  if (error || !Array.isArray(data)) {
    throw new Error("Word connections pool query failed");
  }

  return data.flatMap((row) => {
    const parsed = wcEligibleRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}
