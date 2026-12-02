import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import {
  buildDailyStateResponse,
  type DailyStateResponse,
} from "@/lib/api/daily-state";
import {
  logicCatalogItemSchema,
  logicNextPuzzleSchema,
  type LogicCatalogItem,
  type LogicNextPuzzle,
  type LogicNextResponse,
} from "@/lib/api/logic";
import {
  buildMeResponse,
  meAchievementCatalogRowSchema,
  meProfileRowSchema,
  meProgressRowSchema,
  meStatsRowSchema,
  meUnlockedAchievementRowSchema,
  type MeResponse,
} from "@/lib/api/me";
import {
  buildBlitzStateResponse,
  type BlitzStateResponse,
} from "@/lib/api/speed-blitz";
import { getRiyadhMidnight, type CivilDate } from "@/lib/game/riyadh-date";
import { shuffle } from "@/lib/game/shuffle";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import type { Database } from "@/lib/supabase/database.types";

const DAY_MS = 24 * 60 * 60 * 1_000;

const meSummaryRpcSchema = z.strictObject({
  profile: meProfileRowSchema.nullable(),
  stats: meStatsRowSchema.nullable(),
  progress: z.array(meProgressRowSchema),
  achievements: z.array(meAchievementCatalogRowSchema),
  unlocked: z.array(meUnlockedAchievementRowSchema),
  challenge_completed: z.boolean(),
});

export async function fetchMeSummaryForUser(
  client: SupabaseClient<Database>,
  userId: string,
  today: CivilDate,
): Promise<MeResponse | null> {
  const { data, error } = await client.rpc("get_me_summary", {
    p_user: userId,
    p_today: today,
  });

  if (error) {
    return null;
  }

  const parsed = meSummaryRpcSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }

  return buildMeResponse({
    today,
    profile: parsed.data.profile,
    stats: parsed.data.stats,
    progress: parsed.data.progress,
    achievementCatalog: parsed.data.achievements,
    unlockedAchievements: parsed.data.unlocked,
    challengeCompleted: parsed.data.challenge_completed,
  });
}

export async function fetchDailyStateForUser(
  client: SupabaseClient<Database>,
  userId: string,
  today: CivilDate,
): Promise<DailyStateResponse | null> {
  const [resultRow, draftRow] = await Promise.all([
    client
      .from("game_results")
      .select("payload")
      .eq("user_id", userId)
      .eq("game", "daily_puzzle")
      .eq("platform_day", today)
      .maybeSingle(),
    client
      .from("daily_drafts")
      .select("platform_day, draft")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (resultRow.error || draftRow.error) {
    return null;
  }

  return buildDailyStateResponse({
    today,
    resultRow: resultRow.data,
    draftRow: draftRow.data,
  });
}

export async function fetchBlitzStateForUser(
  client: SupabaseClient<Database>,
  userId: string,
  today: CivilDate,
): Promise<BlitzStateResponse | null> {
  const weekStart = resolveBlitzWeekStart(today);
  const dayStartUtc = getRiyadhMidnight(today);
  const dayEndUtc = new Date(dayStartUtc.getTime() + DAY_MS);

  const [runsTodayResult, weeklyBestResult, progressResult] = await Promise.all([
    client
      .from("blitz_runs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("started_at", dayStartUtc.toISOString())
      .lt("started_at", dayEndUtc.toISOString()),
    client
      .from("blitz_runs")
      .select("score")
      .eq("user_id", userId)
      .eq("week_start", weekStart)
      .eq("status", "closed")
      .order("score", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from("game_progress")
      .select("plays, best_score")
      .eq("user_id", userId)
      .eq("game", "speed_blitz")
      .maybeSingle(),
  ]);

  if (runsTodayResult.error || weeklyBestResult.error || progressResult.error) {
    return null;
  }

  return buildBlitzStateResponse({
    runsToday: runsTodayResult.count ?? 0,
    weeklyBestRow: weeklyBestResult.data,
    progressRow: progressResult.data,
  });
}

async function fetchLogicCatalog(
  client: SupabaseClient<Database>,
  userId: string | null,
): Promise<LogicCatalogItem[] | null> {
  const { data, error } = await client.rpc("get_logic_catalog", {
    p_user_id: userId,
  });

  if (error || !Array.isArray(data)) {
    return null;
  }

  return data
    .flatMap((row) => {
      const parsed = logicCatalogItemSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .sort((left, right) => left.size - right.size || left.id - right.id);
}

async function fetchApprovedLogicPuzzleById(
  client: SupabaseClient<Database>,
  puzzleId: number,
): Promise<{ readonly ok: true; readonly puzzle: LogicNextPuzzle | null } | { readonly ok: false }> {
  const { data, error } = await client
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("id", puzzleId)
    .eq("status", "approved")
    .maybeSingle();

  if (error) {
    return { ok: false };
  }

  if (data === null) {
    return { ok: true, puzzle: null };
  }

  const parsed = logicNextPuzzleSchema.safeParse(data);
  return {
    ok: true,
    puzzle: parsed.success ? parsed.data : null,
  };
}

export async function fetchLogicNextForUser(options: {
  readonly client: SupabaseClient<Database>;
  readonly userId: string | null;
  readonly requestedSize: number | null;
  readonly requestedId: number | null;
}): Promise<
  | { readonly ok: true; readonly data: LogicNextResponse }
  | { readonly ok: false; readonly code: "INVALID_PAYLOAD" | "PUZZLE_UNAVAILABLE" }
> {
  const { client, userId, requestedSize, requestedId } = options;

  if (requestedId !== null) {
    const [catalog, puzzleResult] = await Promise.all([
      fetchLogicCatalog(client, userId),
      fetchApprovedLogicPuzzleById(client, requestedId),
    ]);

    if (catalog === null || !puzzleResult.ok || catalog.length === 0) {
      return { ok: false, code: "PUZZLE_UNAVAILABLE" };
    }

    const catalogEntry = catalog.find((item) => item.id === requestedId);
    if (
      catalogEntry === undefined ||
      (requestedSize !== null && catalogEntry.size !== requestedSize)
    ) {
      return { ok: false, code: "INVALID_PAYLOAD" };
    }

    const selected = puzzleResult.puzzle;
    if (
      selected === null ||
      (requestedSize !== null && selected.size !== requestedSize)
    ) {
      return { ok: false, code: "PUZZLE_UNAVAILABLE" };
    }

    return {
      ok: true,
      data: {
        puzzle: { id: selected.id, size: selected.size, payload: selected.payload },
        repeat: userId !== null && catalogEntry.solved,
        catalog,
      },
    };
  }

  const catalog = await fetchLogicCatalog(client, userId);
  if (catalog === null || catalog.length === 0) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const scoped =
    requestedSize === null
      ? catalog
      : catalog.filter((item) => item.size === requestedSize);

  if (scoped.length === 0) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const unsolved = scoped.filter((item) => !item.solved);
  const pool = unsolved.length > 0 ? unsolved : scoped;
  const chosen = shuffle(pool)[0]!;

  const puzzleResult = await fetchApprovedLogicPuzzleById(client, chosen.id);
  if (!puzzleResult.ok || puzzleResult.puzzle === null) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const puzzle = puzzleResult.puzzle;
  return {
    ok: true,
    data: {
      puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
      repeat: userId !== null && unsolved.length === 0,
      catalog,
    },
  };
}
