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

const dailyStateRpcSchema = z.strictObject({
  result_payload: z.unknown().nullable(),
  draft_day: z.string().nullable(),
  draft: z.unknown().nullable(),
});

const blitzStateRpcSchema = z.strictObject({
  runs_today: z.number().int().min(0),
  weekly_best: z.number().int().min(0).nullable(),
  plays: z.number().int().min(0),
  best_score: z.number().int().min(0),
});

export async function fetchDailyStateForUser(
  client: SupabaseClient<Database>,
  userId: string,
  today: CivilDate,
): Promise<DailyStateResponse | null> {
  const { data, error } = await client.rpc("get_daily_state", {
    p_user: userId,
    p_today: today,
  });

  if (error) {
    return null;
  }

  const parsed = dailyStateRpcSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }

  return buildDailyStateResponse({
    today,
    resultRow:
      parsed.data.result_payload === null
        ? null
        : { payload: parsed.data.result_payload },
    draftRow:
      parsed.data.draft_day === null
        ? null
        : { platform_day: parsed.data.draft_day, draft: parsed.data.draft },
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

  const { data, error } = await client.rpc("get_blitz_state", {
    p_user: userId,
    p_week_start: weekStart,
    p_day_start: dayStartUtc.toISOString(),
    p_day_end: dayEndUtc.toISOString(),
  });

  if (error) {
    return null;
  }

  const parsed = blitzStateRpcSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }

  return buildBlitzStateResponse({
    runsToday: parsed.data.runs_today,
    weeklyBestRow:
      parsed.data.weekly_best === null ? null : { score: parsed.data.weekly_best },
    progressRow: {
      plays: parsed.data.plays,
      best_score: parsed.data.best_score,
    },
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
