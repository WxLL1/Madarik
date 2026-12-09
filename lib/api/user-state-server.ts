import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";

import {
  buildDailyStateResponse,
  type DailyStateResponse,
} from "@/lib/api/daily-state";
import {
  leaderboardMeResponseSchema,
  type LeaderboardMeResponse,
} from "@/lib/api/leaderboards";
import { createGameSessionToken } from "@/lib/api/game-session-token";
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
  meGameAverageRowSchema,
  meProfileRowSchema,
  meProgressRowSchema,
  meRecentDayRowSchema,
  meStatsRowSchema,
  meUnlockedAchievementRowSchema,
  type MeResponse,
} from "@/lib/api/me";
import {
  buildBlitzStateResponse,
  type BlitzStateResponse,
} from "@/lib/api/speed-blitz";
import { buildNBackStateFromRpc, type NBackStateResponse } from "@/lib/api/n-back";
import {
  getCachedLogicBaseCatalog,
  getCachedLogicPuzzleById,
  getCachedWordConnectionsPool,
} from "@/lib/api/public-cache";
import { logServerError } from "@/lib/api/server-log";
import {
  sudokuNextResponseSchema,
  type SudokuNextResponse,
  type SudokuUnlocksSummary,
} from "@/lib/api/sudoku";
import { createSudokuChallengeToken } from "@/lib/api/sudoku-challenge-token";
import type { WordConnectionsNextResponse } from "@/lib/api/word-connections";
import { getRiyadhMidnight, type CivilDate } from "@/lib/game/riyadh-date";
import { shuffle } from "@/lib/game/shuffle";
import type { SudokuSize } from "@/lib/game/sudoku";
import { deriveSudokuSeedFromNonce, generateSeededSudoku } from "@/lib/api/sudoku-seed";
import { resolveSudokuUnlocks, type SudokuSolves } from "@/lib/progression/adaptive";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Per-request memoized `/api/me` summary loader shared across SSR `<Suspense>`
 * boundaries (`ServerSessionBridge`, `ServerAccountMenu`, `HomeMePrefetch`, etc.)
 * so `get_me_summary` runs at most once per request.
 */
export const getCachedRequestMeSummary = cache(
  async (userId: string, today: CivilDate): Promise<MeResponse | null> => {
    try {
      return await fetchMeSummaryForUser(
        createSupabaseServiceRoleClient(),
        userId,
        today,
      );
    } catch (error) {
      logServerError(
        {
          event: "ssr_me_summary_fallback",
          code: "ME_SUMMARY_FAILED",
          details: { today },
        },
        error,
      );
      return null;
    }
  },
);

const meSummaryRpcSchema = z.strictObject({
  profile: meProfileRowSchema.nullable(),
  stats: meStatsRowSchema.nullable(),
  progress: z.array(meProgressRowSchema),
  achievements: z.array(meAchievementCatalogRowSchema),
  unlocked: z.array(meUnlockedAchievementRowSchema),
  challenge_completed: z.boolean(),
  recent_days: z.array(meRecentDayRowSchema).optional().default([]),
  game_averages: z.array(meGameAverageRowSchema).optional().default([]),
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
    recentDays: parsed.data.recent_days,
    gameAverages: parsed.data.game_averages,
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

  const initialState = buildDailyStateResponse({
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

  if (initialState.result !== null) {
    return initialState;
  }

  const sessionToken = createGameSessionToken({
    userId,
    game: "daily_puzzle",
    day: today,
    draftCount: initialState.draft?.completedStages.length ?? 0,
  });

  return buildDailyStateResponse({
    today,
    resultRow: null,
    draftRow:
      parsed.data.draft_day === null
        ? null
        : { platform_day: parsed.data.draft_day, draft: parsed.data.draft },
    sessionToken,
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

export async function fetchLeaderboardMeForUser(
  client: SupabaseClient<Database>,
  userId: string,
  today: CivilDate,
): Promise<LeaderboardMeResponse | null> {
  const weekStart = resolveBlitzWeekStart(today);
  const { data, error } = await client.rpc("get_leaderboards_me", {
    p_user: userId,
    p_week_start: weekStart,
  });

  if (error) {
    return null;
  }

  const parsed = leaderboardMeResponseSchema.safeParse({ boards: data });
  if (!parsed.success) {
    return null;
  }

  return parsed.data;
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
): Promise<
  | { readonly ok: true; readonly puzzle: LogicNextPuzzle | null }
  | { readonly ok: false }
> {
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

const solvedPuzzleIdRowSchema = z.strictObject({
  puzzle_id: z.string().min(1),
});

async function fetchSolvedLogicIds(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<Set<number> | null> {
  const { data, error } = await client.rpc("get_user_solved_puzzle_ids", {
    p_user: userId,
    p_game: "logic_grid",
  });

  if (error || !Array.isArray(data)) {
    return null;
  }

  const solved = new Set<number>();
  for (const row of data) {
    const parsed = solvedPuzzleIdRowSchema.safeParse(row);
    if (!parsed.success) {
      continue;
    }
    const id = Number(parsed.data.puzzle_id);
    if (Number.isSafeInteger(id) && id > 0) {
      solved.add(id);
    }
  }
  return solved;
}

/**
 * Cache-backed Logic Grid loader used by SSR prefetching and `/api/games/logic/next`.
 * Reads catalog metadata and puzzle payloads from Next's `'use cache'` layer,
 * querying only the signed-in user's solved IDs when needed.
 */
export async function fetchCachedLogicNextForUser(options: {
  readonly client: SupabaseClient<Database>;
  readonly userId: string | null;
  readonly requestedSize: number | null;
  readonly requestedId: number | null;
}): Promise<
  | { readonly ok: true; readonly data: LogicNextResponse }
  | { readonly ok: false; readonly code: "INVALID_PAYLOAD" | "PUZZLE_UNAVAILABLE" }
> {
  const { client, userId, requestedSize, requestedId } = options;

  const baseCatalog = await getCachedLogicBaseCatalog();
  if (baseCatalog.length === 0) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const solvedSet = userId !== null ? await fetchSolvedLogicIds(client, userId) : null;

  if (userId !== null && solvedSet === null) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const catalog: LogicCatalogItem[] =
    solvedSet === null
      ? baseCatalog
      : baseCatalog.map((item) => ({
          ...item,
          solved: solvedSet.has(item.id),
        }));

  if (requestedId !== null) {
    const catalogEntry = catalog.find((item) => item.id === requestedId);
    if (
      catalogEntry === undefined ||
      (requestedSize !== null && catalogEntry.size !== requestedSize)
    ) {
      return { ok: false, code: "INVALID_PAYLOAD" };
    }

    const selected = await getCachedLogicPuzzleById(requestedId);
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

  const puzzle = await getCachedLogicPuzzleById(chosen.id);
  if (puzzle === null) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  return {
    ok: true,
    data: {
      puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
      repeat: userId !== null && unsolved.length === 0,
      catalog,
    },
  };
}

/**
 * Cache-backed Word Connections loader for `/word-connections` SSR prefetching
 * and `GET /api/games/word-connections/next`. Never exposes today's or future
 * scheduled daily puzzles.
 */
export async function fetchCachedWordConnectionsNextForUser(options: {
  readonly client: SupabaseClient<Database>;
  readonly userId: string | null;
  readonly today: CivilDate;
  readonly excludeId?: string | null;
}): Promise<WordConnectionsNextResponse | null> {
  const { client, userId, today, excludeId = null } = options;

  const [poolSettled, solvedSettled] = await Promise.allSettled([
    getCachedWordConnectionsPool(today),
    userId !== null
      ? Promise.resolve().then(() =>
          client.rpc("get_user_solved_puzzle_ids", {
            p_user: userId,
            p_game: "word_connections",
          }),
        )
      : Promise.resolve(null),
  ]);

  if (poolSettled.status === "rejected") {
    throw poolSettled.reason;
  }
  if (solvedSettled.status === "rejected") {
    throw solvedSettled.reason;
  }

  const pool = poolSettled.value;
  const solvedResult = solvedSettled.value;

  if (pool.length === 0) {
    return null;
  }

  if (
    solvedResult !== null &&
    (solvedResult.error || !Array.isArray(solvedResult.data))
  ) {
    return null;
  }

  const poolIds = new Set(pool.map((item) => item.id));
  const solvedIds = new Set<string>();
  for (const row of solvedResult?.data ?? []) {
    const parsed = solvedPuzzleIdRowSchema.safeParse(row);
    if (parsed.success && poolIds.has(parsed.data.puzzle_id)) {
      solvedIds.add(parsed.data.puzzle_id);
    }
  }

  const unsolved = pool.filter((item) => !solvedIds.has(item.id));
  const repeat = userId !== null && unsolved.length === 0;
  const activeGroup = repeat ? pool : unsolved;
  const withoutExcluded =
    excludeId !== null
      ? activeGroup.filter((item) => item.id !== excludeId)
      : activeGroup;
  const candidates = withoutExcluded.length > 0 ? withoutExcluded : activeGroup;
  const chosen = shuffle(candidates)[0]!;

  return {
    puzzle: chosen,
    repeat,
    solvedCount: solvedIds.size,
    totalCount: pool.length,
    session_token:
      userId !== null
        ? createGameSessionToken({
            userId,
            game: "word_connections",
            puzzleId: chosen.id,
          })
        : null,
  };
}

export async function fetchNBackStateForUser(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<NBackStateResponse | null> {
  const { data, error } = await client.rpc("get_nback_state", {
    p_user_id: userId,
  });

  if (error || data === null) {
    return null;
  }

  return buildNBackStateFromRpc(data);
}

const sudokuSolvesRpcSchema = z.strictObject({
  "4": z.number().int().min(0),
  "6": z.number().int().min(0),
  "9": z.number().int().min(0),
});

function toSudokuUnlocksSummary(solves: SudokuSolves): {
  readonly unlocked: ReturnType<typeof resolveSudokuUnlocks>["unlocked"];
  readonly summary: SudokuUnlocksSummary;
} {
  const unlocks = resolveSudokuUnlocks(solves);
  return {
    unlocked: unlocks.unlocked,
    summary: {
      unlocked: {
        "4": unlocks.unlocked[4],
        "6": unlocks.unlocked[6],
        "9": unlocks.unlocked[9],
      },
      solves: {
        "4": solves[4],
        "6": solves[6],
        "9": solves[9],
      },
      remainingToNext: unlocks.remainingToNext,
    },
  };
}

export type SudokuNextServerResult =
  | { readonly ok: true; readonly data: SudokuNextResponse }
  | {
      readonly ok: false;
      readonly code: "ADAPTIVE_LOCKED";
      readonly remainingToNext: number;
    }
  | { readonly ok: false; readonly code: "PUZZLE_UNAVAILABLE" };

export async function fetchSudokuNextForUser(options: {
  readonly userId: string | null;
  readonly requestedSize: SudokuSize;
  readonly getClient?: () => SupabaseClient<Database>;
}): Promise<SudokuNextServerResult> {
  let solves: SudokuSolves = { 4: 0, 6: 0, 9: 0 };

  if (options.userId !== null) {
    const client = options.getClient
      ? options.getClient()
      : createSupabaseServiceRoleClient();
    const { data, error } = await client.rpc("get_sudoku_solves", {
      p_user_id: options.userId,
    });

    if (error) {
      return { ok: false, code: "PUZZLE_UNAVAILABLE" };
    }

    const parsedSolves = sudokuSolvesRpcSchema.safeParse(data);
    if (!parsedSolves.success) {
      return { ok: false, code: "PUZZLE_UNAVAILABLE" };
    }

    solves = {
      4: parsedSolves.data["4"],
      6: parsedSolves.data["6"],
      9: parsedSolves.data["9"],
    };
  }

  const { unlocked, summary } = toSudokuUnlocksSummary(solves);
  if (!unlocked[options.requestedSize]) {
    return {
      ok: false,
      code: "ADAPTIVE_LOCKED",
      remainingToNext: summary.remainingToNext ?? 0,
    };
  }

  const nonce = randomUUID();
  const seed = deriveSudokuSeedFromNonce(nonce, options.requestedSize);
  const generated = generateSeededSudoku(options.requestedSize, seed);
  const challengeToken = createSudokuChallengeToken({
    nonce,
    userId: options.userId,
    size: generated.size,
    solution: generated.solution,
  });

  const payload = sudokuNextResponseSchema.parse({
    puzzle: {
      challenge_token: challengeToken,
      size: generated.size,
      payload: { givens: generated.givens },
    },
    repeat: false,
    unlocks: summary,
  });

  return { ok: true, data: payload };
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
