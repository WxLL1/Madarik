import "server-only";

import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { sameJsonPayload } from "@/lib/api/canonical-json";
import type { DailyErrorCode } from "@/lib/api/daily";
import { getServerEnv } from "@/lib/env.server";
import {
  buildDailyStagePlan,
  createSeededRandom,
  DAILY_LOGIC_STAGE_CONFIG,
  DAILY_MATRIX_STAGE_CONFIG,
  DAILY_NBACK_STAGE_CONFIG,
  DAILY_REVERSE_RECALL_STAGE_CONFIG,
  DAILY_SUDOKU_STAGE_CONFIG,
  DAILY_WORD_CONNECTIONS_MISTAKES,
  dailyBundlePayloadSchema,
  type DailyBundlePayload,
  type DailyLogicStage,
  type DailyStage,
  type DailyStageDifficulty,
  type DailySudokuStage,
} from "@/lib/game/daily-bundle";
import { logicPayloadSchema, logicSizeSchema } from "@/lib/game/logic-grid";
import { generateMatrixPattern } from "@/lib/game/matrix";
import { generateNBackSequence, NBACK_SYMBOLS } from "@/lib/game/n-back";
import { generateReverseRecallSequence } from "@/lib/game/reverse-recall";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { puzzleSchema } from "@/lib/game/schemas";
import { generateUniqueSudoku } from "@/lib/game/sudoku-generator";
import type { Database } from "@/lib/supabase/database.types";

const dailyPuzzleRowSchema = z.strictObject({
  payload: z.unknown(),
  publish_date: z.iso.date(),
});

const logicPuzzleRowSchema = z.strictObject({
  id: z.number().int().positive(),
  size: logicSizeSchema,
  payload: z.unknown(),
});

const logicSolutionRowSchema = z.strictObject({
  solution: z.unknown(),
});

function deriveDailySecretSeed(puzzleDate: CivilDate, namespace: string): string {
  const { BETTER_AUTH_SECRET } = getServerEnv();
  return createHmac("sha256", BETTER_AUTH_SECRET)
    .update(`madarik:daily:${puzzleDate}:${namespace}`)
    .digest("hex");
}

const DAILY_SUDOKU_CACHE_MAX_ENTRIES = 16;

type CachedDailySudoku = {
  readonly stage: DailySudokuStage;
  readonly solution: readonly number[];
};

const dailySudokuSolutionCache = new Map<string, CachedDailySudoku>();

/** Clears the in-process daily Sudoku cache (intended for unit tests only). */
export function clearDailySudokuCacheForTests(): void {
  dailySudokuSolutionCache.clear();
}

function buildDailySudokuWithSolution(
  puzzleDate: CivilDate,
  stageIndex: number,
  difficulty: DailyStageDifficulty,
): { readonly stage: DailySudokuStage; readonly solution: number[] } {
  const seed = deriveDailySecretSeed(puzzleDate, `sudoku:${stageIndex}:${difficulty}`);
  const cacheKey = `${puzzleDate}:${stageIndex}:${difficulty}:${seed}`;
  const cached = dailySudokuSolutionCache.get(cacheKey);
  if (cached) {
    // Refresh insertion order for LRU behavior on repeated requests.
    dailySudokuSolutionCache.delete(cacheKey);
    dailySudokuSolutionCache.set(cacheKey, cached);
    return {
      stage: {
        ...cached.stage,
        givens: [...cached.stage.givens],
      },
      solution: [...cached.solution],
    };
  }

  const config = DAILY_SUDOKU_STAGE_CONFIG[difficulty];
  const random = createSeededRandom(seed);
  const generated = generateUniqueSudoku(config.size, config.difficulty, random);

  const entry: CachedDailySudoku = {
    stage: {
      stageIndex,
      game: "sudoku",
      difficulty,
      size: config.size,
      sudokuDifficulty: config.difficulty,
      givens: [...generated.givens],
    },
    solution: [...generated.solution],
  };

  if (dailySudokuSolutionCache.size >= DAILY_SUDOKU_CACHE_MAX_ENTRIES) {
    const oldestKey = dailySudokuSolutionCache.keys().next().value;
    if (oldestKey !== undefined) {
      dailySudokuSolutionCache.delete(oldestKey);
    }
  }
  dailySudokuSolutionCache.set(cacheKey, entry);

  return {
    stage: {
      ...entry.stage,
      givens: [...entry.stage.givens],
    },
    solution: [...entry.solution],
  };
}

async function selectDailyLogicStage(
  client: SupabaseClient<Database>,
  puzzleDate: CivilDate,
  stageIndex: number,
  difficulty: DailyStageDifficulty,
): Promise<
  | { readonly ok: true; readonly stage: DailyLogicStage }
  | { readonly ok: false; readonly code: DailyErrorCode }
> {
  const config = DAILY_LOGIC_STAGE_CONFIG[difficulty];
  const random = createSeededRandom(
    deriveDailySecretSeed(puzzleDate, `logic:${stageIndex}:${difficulty}`),
  );

  // Pin today's Logic Grid puzzle atomically per platform day so mid-day
  // draft -> approved additions never drift against CDN-cached /api/daily.
  if (typeof (client as { rpc?: unknown }).rpc === "function") {
    const { data: pinnedData, error: pinnedError } = await client.rpc(
      "get_or_pin_daily_logic",
      {
        p_platform_day: puzzleDate,
        p_size: config.size,
        p_difficulty: difficulty,
        p_rand: random(),
      },
    );

    if (pinnedError) {
      return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
    }

    const pinnedRows = Array.isArray(pinnedData) ? pinnedData : [];
    const firstRow = pinnedRows[0];
    if (!firstRow) {
      return { ok: false, code: "DAILY_PUZZLE_NOT_FOUND" };
    }

    const outer = logicPuzzleRowSchema.safeParse(firstRow);
    const payload = outer.success
      ? logicPayloadSchema.safeParse(outer.data.payload)
      : null;

    if (!outer.success || !payload?.success) {
      return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
    }

    return {
      ok: true,
      stage: {
        stageIndex,
        game: "logic_grid",
        difficulty,
        puzzleId: outer.data.id,
        size: outer.data.size,
        title: payload.data.title,
        payload: payload.data,
      },
    };
  }

  const { data, error } = await client
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("status", "approved")
    .eq("size", config.size)
    .order("id", { ascending: true });

  if (error) {
    return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
  }

  const parsedRows = (data ?? []).flatMap((row) => {
    const outer = logicPuzzleRowSchema.safeParse(row);
    if (!outer.success) {
      return [];
    }
    const payload = logicPayloadSchema.safeParse(outer.data.payload);
    if (!payload.success) {
      return [];
    }
    const directClues = payload.data.clues.filter(
      (clue) => clue.relation.kind === "is",
    ).length;
    return [
      {
        id: outer.data.id,
        size: outer.data.size,
        payload: payload.data,
        directClues,
      },
    ];
  });

  if (parsedRows.length === 0) {
    return { ok: false, code: "DAILY_PUZZLE_NOT_FOUND" };
  }

  let pool = parsedRows;
  if (config.size === 3 && parsedRows.length >= 2) {
    const byDirectness = [...parsedRows].sort(
      (left, right) => right.directClues - left.directClues || left.id - right.id,
    );
    const midpoint = Math.ceil(byDirectness.length / 2);
    pool =
      difficulty === "easy"
        ? byDirectness.slice(0, midpoint)
        : byDirectness.slice(Math.floor(byDirectness.length / 2));
  }

  const chosen = pool[Math.floor(random() * pool.length)]!;

  return {
    ok: true,
    stage: {
      stageIndex,
      game: "logic_grid",
      difficulty,
      puzzleId: chosen.id,
      size: chosen.size,
      title: chosen.payload.title,
      payload: chosen.payload,
    },
  };
}

export async function buildDailyBundle(input: {
  readonly client: SupabaseClient<Database>;
  readonly puzzleDate: CivilDate;
  readonly number: number;
}): Promise<
  | { readonly ok: true; readonly bundle: DailyBundlePayload }
  | { readonly ok: false; readonly code: DailyErrorCode }
> {
  const { client, puzzleDate, number } = input;
  const plan = buildDailyStagePlan(puzzleDate);

  const wordSlot = plan.find((slot) => slot.game === "word_connections")!;
  const logicSlot = plan.find((slot) => slot.game === "logic_grid")!;

  const [wordResult, logicResult] = await Promise.all([
    client
      .from("puzzles")
      .select("payload, publish_date")
      .eq("type", "word_connections")
      .eq("status", "approved")
      .eq("usage", "daily")
      .eq("publish_date", puzzleDate)
      .maybeSingle(),
    selectDailyLogicStage(
      client,
      puzzleDate,
      logicSlot.stageIndex,
      logicSlot.difficulty,
    ),
  ]);

  if (wordResult.error) {
    return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
  }
  if (wordResult.data === null) {
    return { ok: false, code: "DAILY_PUZZLE_NOT_FOUND" };
  }

  const wordRow = dailyPuzzleRowSchema.safeParse(wordResult.data);
  if (!wordRow.success || wordRow.data.publish_date !== puzzleDate) {
    return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
  }

  const parsedWordPuzzle = puzzleSchema.safeParse(wordRow.data.payload);
  if (!parsedWordPuzzle.success) {
    return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
  }

  if (!logicResult.ok) {
    return logicResult;
  }

  const stages: DailyStage[] = plan.map((slot) => {
    switch (slot.game) {
      case "word_connections":
        return {
          stageIndex: wordSlot.stageIndex,
          game: "word_connections",
          difficulty: slot.difficulty,
          maxMistakes: DAILY_WORD_CONNECTIONS_MISTAKES[slot.difficulty],
          puzzle: parsedWordPuzzle.data,
        };
      case "matrix": {
        const config = DAILY_MATRIX_STAGE_CONFIG[slot.difficulty];
        const random = createSeededRandom(
          deriveDailySecretSeed(puzzleDate, `matrix:${slot.stageIndex}`),
        );
        const patterns = Array.from({ length: config.maxAttempts }, () =>
          generateMatrixPattern(
            { tileCount: config.tileCount, litCount: config.litCount },
            random,
          ),
        );
        return {
          stageIndex: slot.stageIndex,
          game: "matrix",
          difficulty: slot.difficulty,
          gridSize: config.gridSize,
          litCount: config.litCount,
          maxAttempts: config.maxAttempts,
          patterns,
        };
      }
      case "sudoku":
        return buildDailySudokuWithSolution(
          puzzleDate,
          slot.stageIndex,
          slot.difficulty,
        ).stage;
      case "logic_grid":
        return logicResult.stage;
      case "n_back": {
        const config = DAILY_NBACK_STAGE_CONFIG[slot.difficulty];
        const random = createSeededRandom(
          deriveDailySecretSeed(puzzleDate, `n_back:${slot.stageIndex}`),
        );
        const sequence = generateNBackSequence(config.level, {
          stepCount: config.stepCount,
          targetCount: config.targetCount,
          symbols: NBACK_SYMBOLS,
          random,
        });
        return {
          stageIndex: slot.stageIndex,
          game: "n_back",
          difficulty: slot.difficulty,
          level: config.level,
          stepCount: config.stepCount,
          targetCount: config.targetCount,
          passAccuracy: config.passAccuracy,
          sequence,
        };
      }
      case "reverse_recall": {
        const config = DAILY_REVERSE_RECALL_STAGE_CONFIG[slot.difficulty];
        const random = createSeededRandom(
          deriveDailySecretSeed(puzzleDate, `reverse_recall:${slot.stageIndex}`),
        );
        const sequences = Array.from({ length: config.maxAttempts }, () =>
          generateReverseRecallSequence(config.length, random),
        );
        return {
          stageIndex: slot.stageIndex,
          game: "reverse_recall",
          difficulty: slot.difficulty,
          length: config.length,
          maxAttempts: config.maxAttempts,
          sequences,
        };
      }
    }
  });

  const parsedBundle = dailyBundlePayloadSchema.safeParse({
    number,
    date: puzzleDate,
    stages,
  });

  if (!parsedBundle.success) {
    return { ok: false, code: "DAILY_PUZZLE_UNAVAILABLE" };
  }

  return { ok: true, bundle: parsedBundle.data };
}

export function verifyDailySudokuSolution(
  puzzleDate: CivilDate,
  stageIndex: number,
  difficulty: DailyStageDifficulty,
  candidateGrid: unknown,
): boolean {
  const plan = buildDailyStagePlan(puzzleDate);
  const slot = plan[stageIndex];
  if (!slot || slot.game !== "sudoku" || slot.difficulty !== difficulty) {
    return false;
  }

  const { solution } = buildDailySudokuWithSolution(puzzleDate, stageIndex, difficulty);
  return sameJsonPayload(candidateGrid, solution);
}

export async function verifyDailyLogicSolutionById(
  client: SupabaseClient<Database>,
  puzzleId: number,
  candidateMapping: unknown,
): Promise<{ readonly ok: true; readonly valid: boolean } | { readonly ok: false }> {
  const { data, error } = await client
    .from("logic_puzzles")
    .select("solution")
    .eq("id", puzzleId)
    .eq("status", "approved")
    .maybeSingle();

  if (error || data === null) {
    return { ok: false };
  }

  const parsed = logicSolutionRowSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false };
  }

  return {
    ok: true,
    valid: sameJsonPayload(candidateMapping, parsed.data.solution),
  };
}

export async function verifyDailyLogicSolution(
  client: SupabaseClient<Database>,
  puzzleDate: CivilDate,
  stageIndex: number,
  difficulty: DailyStageDifficulty,
  candidateMapping: unknown,
): Promise<{ readonly ok: true; readonly valid: boolean } | { readonly ok: false }> {
  const plan = buildDailyStagePlan(puzzleDate);
  const slot = plan[stageIndex];
  if (!slot || slot.game !== "logic_grid" || slot.difficulty !== difficulty) {
    return { ok: true, valid: false };
  }

  const selected = await selectDailyLogicStage(
    client,
    puzzleDate,
    stageIndex,
    difficulty,
  );
  if (!selected.ok) {
    return { ok: false };
  }

  return verifyDailyLogicSolutionById(
    client,
    selected.stage.puzzleId,
    candidateMapping,
  );
}
