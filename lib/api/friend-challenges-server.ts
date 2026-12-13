import "server-only";

import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { sameJsonPayload } from "@/lib/api/canonical-json";
import {
  createFriendChallengeResponseSchema,
  loadedFriendChallengeSchema,
  type CreateFriendChallengeRequest,
  type CreateFriendChallengeResponse,
  type LoadedFriendChallenge,
  type VerifyFriendChallengeRequest,
} from "@/lib/api/friend-challenges-schemas";
import type { GameErrorCode } from "@/lib/api/game-errors";
import { createGameSessionToken } from "@/lib/api/game-session-token";
import { sanitizeBlitzQuestionPayload } from "@/lib/api/speed-blitz";
import type { DrawnBlitzQuestion } from "@/lib/api/speed-blitz-bank";
import { verifyGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import {
  createSudokuChallengeToken,
  hashSudokuSolution,
  verifySudokuChallengeSolution,
  verifySudokuChallengeToken,
} from "@/lib/api/sudoku-challenge-token";
import {
  deriveSudokuSeedFromNonce,
  formatSudokuDuelRef,
  generateSeededSudoku,
  parseSudokuDuelRef,
} from "@/lib/api/sudoku-seed";
import {
  buildFriendDuelShareText,
  buildFriendDuelUrl,
  buildWhatsAppDuelUrl,
  buildXDuelUrl,
  formatDuelBenchmarkSummary,
  FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME,
  FRIEND_CHALLENGE_TTL_DAYS,
  friendChallengeCodeSchema,
  friendChallengeGameSchema,
  logicGridDuelMetricsSchema,
  speedBlitzDuelMetricsSchema,
  sudokuDuelMetricsSchema,
  wordConnectionsDuelMetricsSchema,
  type FriendChallengeMetrics,
} from "@/lib/game/friend-challenge";
import { logicPayloadSchema, logicSizeSchema } from "@/lib/game/logic-grid";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { puzzleSchema } from "@/lib/game/schemas";
import { calculateBlitzAccuracy } from "@/lib/game/speed-blitz-run";
import { resolveSudokuUnlocks } from "@/lib/progression/adaptive";
import type { Database } from "@/lib/supabase/database.types";

const CHALLENGE_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CHALLENGE_CODE_LENGTH = 8;
const MAX_CODE_INSERT_ATTEMPTS = 4;

const storedChallengeRowSchema = z.strictObject({
  code: friendChallengeCodeSchema,
  game: friendChallengeGameSchema,
  seed_or_puzzle_id: z.string().min(1),
  creator_display_name: z.string().min(1),
  creator_score: z.number().int().min(0),
  creator_metrics: z.unknown(),
  payload: z.unknown(),
  created_at: z.string().min(1),
  expires_at: z.string().min(1),
  expired: z.boolean(),
});

const blitzPayloadConfigSchema = z.strictObject({
  question_ids: z.array(z.number().int().positive()).min(1).max(160),
});

function generateChallengeCode(): string {
  const bytes = randomBytes(CHALLENGE_CODE_LENGTH);
  let code = "";
  for (let i = 0; i < CHALLENGE_CODE_LENGTH; i += 1) {
    code += CHALLENGE_CODE_ALPHABET[bytes[i]! % CHALLENGE_CODE_ALPHABET.length];
  }
  return code;
}

async function resolveCreatorDisplayName(
  client: SupabaseClient<Database>,
  userId: string | null,
  fallbackUserName?: string | null,
): Promise<string> {
  if (userId === null) {
    return FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME;
  }

  const { data: profile } = await client
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();

  const rawName = profile?.display_name ?? fallbackUserName ?? "";
  const trimmed = rawName.trim();
  return trimmed.length > 0
    ? trimmed.slice(0, 60)
    : FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME;
}

export type CreateChallengeResult =
  | { readonly ok: true; readonly data: CreateFriendChallengeResponse }
  | { readonly ok: false; readonly code: GameErrorCode };

export async function createFriendChallengeOnServer(options: {
  readonly client: SupabaseClient<Database>;
  readonly userId: string | null;
  readonly fallbackUserName?: string | null;
  readonly input: CreateFriendChallengeRequest;
  readonly siteUrl: string;
}): Promise<CreateChallengeResult> {
  const { client, userId, fallbackUserName = null, input, siteUrl } = options;
  const today = getRiyadhToday(new Date());

  let seedOrPuzzleId: string;
  let creatorScore: number;
  let creatorMetrics: FriendChallengeMetrics;
  let challengePayload: Record<string, unknown> = {};

  switch (input.game) {
    case "speed_blitz": {
      let score: number;
      let maxCombo: number;
      let correct: number;
      let wrong: number;
      let questionIds: number[];

      if (input.run_id !== undefined) {
        if (userId === null) {
          return { ok: false, code: "UNAUTHORIZED" };
        }
        const { data: runRow, error: runError } = await client
          .from("blitz_runs")
          .select("id, user_id, status, score, max_combo, correct, wrong, question_ids")
          .eq("id", input.run_id)
          .eq("user_id", userId)
          .maybeSingle();

        if (runError || runRow === null || runRow.status !== "closed") {
          return { ok: false, code: "RUN_NOT_FOUND" };
        }

        score = runRow.score;
        maxCombo = runRow.max_combo;
        correct = runRow.correct;
        wrong = runRow.wrong;
        questionIds = runRow.question_ids;
        seedOrPuzzleId = runRow.id;
      } else if (input.guest_token !== undefined) {
        const verifiedGuest = verifyGuestBlitzRunToken(input.guest_token);
        if (verifiedGuest === null) {
          return { ok: false, code: "INVALID_PAYLOAD" };
        }
        score = verifiedGuest.score;
        maxCombo = verifiedGuest.maxCombo;
        correct = verifiedGuest.correct;
        wrong = verifiedGuest.wrong;
        questionIds = verifiedGuest.issuedIds;
        seedOrPuzzleId = `guest:${verifiedGuest.nonce ?? "blitz"}`;
      } else {
        return { ok: false, code: "INVALID_PAYLOAD" };
      }

      if (questionIds.length === 0 || questionIds.length > 160) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      const accuracy = calculateBlitzAccuracy(correct, wrong);
      creatorScore = score;
      creatorMetrics = speedBlitzDuelMetricsSchema.parse({
        score,
        maxCombo,
        accuracy,
        correct,
        wrong,
      });
      challengePayload = { question_ids: questionIds };
      break;
    }

    case "word_connections": {
      const validOutcomeMistakes =
        (input.outcome === "win" && input.mistakes >= 0 && input.mistakes <= 3) ||
        (input.outcome === "loss" && input.mistakes === 4);
      if (!validOutcomeMistakes) {
        return { ok: false, code: "INVALID_PAYLOAD" };
      }

      const { data: puzzleRow, error: puzzleError } = await client
        .from("puzzles")
        .select("id, usage, publish_date, payload")
        .eq("id", input.puzzle_id)
        .eq("type", "word_connections")
        .eq("status", "approved")
        .maybeSingle();

      if (puzzleError || puzzleRow === null) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      const isAvailable =
        puzzleRow.usage === "bank" ||
        (puzzleRow.usage === "daily" &&
          puzzleRow.publish_date !== null &&
          puzzleRow.publish_date < today);
      if (!isAvailable || !puzzleSchema.safeParse(puzzleRow.payload).success) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      seedOrPuzzleId = puzzleRow.id;
      creatorScore = input.outcome === "win" ? 1 : 0;
      creatorMetrics = wordConnectionsDuelMetricsSchema.parse({
        outcome: input.outcome,
        mistakes: input.mistakes,
        timeMs: input.time_ms,
      });
      break;
    }

    case "sudoku": {
      const tokenPayload = verifySudokuChallengeToken(input.challenge_token);
      if (tokenPayload === null) {
        return { ok: false, code: "INVALID_PAYLOAD" };
      }
      if (tokenPayload.userId !== null && tokenPayload.userId !== userId) {
        return { ok: false, code: "UNAUTHORIZED" };
      }
      if (!verifySudokuChallengeSolution(tokenPayload, input.solution)) {
        return { ok: false, code: "SOLUTION_MISMATCH" };
      }

      const seed = deriveSudokuSeedFromNonce(tokenPayload.nonce, tokenPayload.size);
      const regenerated = generateSeededSudoku(tokenPayload.size, seed);
      if (hashSudokuSolution(regenerated.solution) !== tokenPayload.solutionHash) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      seedOrPuzzleId = formatSudokuDuelRef(tokenPayload.size, seed);
      creatorScore = input.time_ms;
      creatorMetrics = sudokuDuelMetricsSchema.parse({
        size: tokenPayload.size,
        timeMs: input.time_ms,
      });
      break;
    }

    case "logic_grid": {
      const { data: logicRow, error: logicError } = await client
        .from("logic_puzzles")
        .select("id, size, payload, solution")
        .eq("id", input.puzzle_id)
        .eq("status", "approved")
        .maybeSingle();

      if (logicError || logicRow === null) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      if (!sameJsonPayload(input.mapping, logicRow.solution)) {
        return { ok: false, code: "SOLUTION_MISMATCH" };
      }

      const parsedSize = logicSizeSchema.safeParse(logicRow.size);
      const parsedPayload = logicPayloadSchema.safeParse(logicRow.payload);
      if (!parsedSize.success || !parsedPayload.success) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      seedOrPuzzleId = String(logicRow.id);
      creatorScore = input.time_ms;
      creatorMetrics = logicGridDuelMetricsSchema.parse({
        size: parsedSize.data,
        title: parsedPayload.data.title,
        timeMs: input.time_ms,
      });
      break;
    }
  }

  const creatorDisplayName = await resolveCreatorDisplayName(
    client,
    userId,
    fallbackUserName,
  );
  const expiresAtIso = new Date(
    Date.now() + FRIEND_CHALLENGE_TTL_DAYS * 24 * 60 * 60 * 1_000,
  ).toISOString();

  for (let attempt = 0; attempt < MAX_CODE_INSERT_ATTEMPTS; attempt += 1) {
    const code = generateChallengeCode();
    const { data, error } = await client.rpc("create_friend_challenge", {
      p_code: code,
      p_game: input.game,
      p_seed_or_puzzle_id: seedOrPuzzleId,
      p_creator_user_id: userId,
      p_creator_display_name: creatorDisplayName,
      p_creator_score: creatorScore,
      p_creator_metrics: creatorMetrics,
      p_payload: challengePayload,
      p_expires_at: expiresAtIso,
    });

    if (error) {
      if (error.code === "23505" && attempt < MAX_CODE_INSERT_ATTEMPTS - 1) {
        continue;
      }
      return { ok: false, code: "INTERNAL_ERROR" };
    }

    const row = z
      .strictObject({
        code: friendChallengeCodeSchema,
        expires_at: z.string().min(1),
      })
      .safeParse({
        code: (data as { code?: unknown } | null)?.code,
        expires_at: (data as { expires_at?: unknown } | null)?.expires_at,
      });
    const resolvedCode = row.success ? row.data.code : code;
    const resolvedExpiresAt = row.success ? row.data.expires_at : expiresAtIso;

    const benchmarkSummary = formatDuelBenchmarkSummary(input.game, creatorMetrics);
    const shareText = buildFriendDuelShareText({
      code: resolvedCode,
      game: input.game,
      creatorDisplayName,
      benchmarkSummary,
      siteUrl,
    });

    return {
      ok: true,
      data: createFriendChallengeResponseSchema.parse({
        code: resolvedCode,
        game: input.game,
        url: buildFriendDuelUrl(siteUrl, resolvedCode),
        shareText,
        whatsappUrl: buildWhatsAppDuelUrl(shareText),
        xUrl: buildXDuelUrl(shareText),
        expiresAt: resolvedExpiresAt,
      }),
    };
  }

  return { ok: false, code: "INTERNAL_ERROR" };
}

export async function loadFriendChallengeMetadata(options: {
  readonly client: SupabaseClient<Database>;
  readonly code: string;
}): Promise<
  | {
      readonly ok: true;
      readonly code: string;
      readonly game: z.infer<typeof friendChallengeGameSchema>;
      readonly creatorDisplayName: string;
      readonly creatorMetrics: FriendChallengeMetrics;
    }
  | { readonly ok: false; readonly code: GameErrorCode }
> {
  const parsedCode = friendChallengeCodeSchema.safeParse(options.code);
  if (!parsedCode.success) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const { data, error } = await options.client.rpc("get_friend_challenge", {
    p_code: parsedCode.data,
  });
  if (error) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (data === null) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const row = storedChallengeRowSchema.safeParse(data);
  if (!row.success) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (row.data.expired) {
    return { ok: false, code: "CHALLENGE_EXPIRED" };
  }

  let parsedMetrics: FriendChallengeMetrics | null = null;
  switch (row.data.game) {
    case "speed_blitz": {
      const m = speedBlitzDuelMetricsSchema.safeParse(row.data.creator_metrics);
      parsedMetrics = m.success ? m.data : null;
      break;
    }
    case "word_connections": {
      const m = wordConnectionsDuelMetricsSchema.safeParse(row.data.creator_metrics);
      parsedMetrics = m.success ? m.data : null;
      break;
    }
    case "sudoku": {
      const m = sudokuDuelMetricsSchema.safeParse(row.data.creator_metrics);
      parsedMetrics = m.success ? m.data : null;
      break;
    }
    case "logic_grid": {
      const m = logicGridDuelMetricsSchema.safeParse(row.data.creator_metrics);
      parsedMetrics = m.success ? m.data : null;
      break;
    }
  }

  if (parsedMetrics === null) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  return {
    ok: true,
    code: row.data.code,
    game: row.data.game,
    creatorDisplayName: row.data.creator_display_name,
    creatorMetrics: parsedMetrics,
  };
}

export type LoadChallengeResult =
  | { readonly ok: true; readonly data: LoadedFriendChallenge }
  | { readonly ok: false; readonly code: GameErrorCode };

export async function loadFriendChallengeForPlayer(options: {
  readonly client: SupabaseClient<Database>;
  readonly code: string;
  readonly userId: string | null;
}): Promise<LoadChallengeResult> {
  const { client, code, userId } = options;
  const parsedCode = friendChallengeCodeSchema.safeParse(code);
  if (!parsedCode.success) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const { data, error } = await client.rpc("get_friend_challenge", {
    p_code: parsedCode.data,
  });

  if (error) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (data === null) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const rowParsed = storedChallengeRowSchema.safeParse(data);
  if (!rowParsed.success) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  const row = rowParsed.data;
  if (row.expired) {
    return { ok: false, code: "CHALLENGE_EXPIRED" };
  }

  const header = {
    code: row.code,
    creatorDisplayName: row.creator_display_name,
    creatorScore: row.creator_score,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };

  switch (row.game) {
    case "speed_blitz": {
      const metrics = speedBlitzDuelMetricsSchema.safeParse(row.creator_metrics);
      const config = blitzPayloadConfigSchema.safeParse(row.payload);
      if (!metrics.success || !config.success) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      return {
        ok: true,
        data: loadedFriendChallengeSchema.parse({
          ...header,
          game: "speed_blitz",
          creatorMetrics: metrics.data,
          questionCount: config.data.question_ids.length,
        }),
      };
    }

    case "word_connections": {
      const metrics = wordConnectionsDuelMetricsSchema.safeParse(row.creator_metrics);
      if (!metrics.success) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      const today = getRiyadhToday(new Date());
      const { data: puzzleRow, error: puzzleError } = await client
        .from("puzzles")
        .select("id, usage, publish_date, payload")
        .eq("id", row.seed_or_puzzle_id)
        .eq("type", "word_connections")
        .eq("status", "approved")
        .maybeSingle();

      if (puzzleError || puzzleRow === null) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }
      const isAvailable =
        puzzleRow.usage === "bank" ||
        (puzzleRow.usage === "daily" &&
          puzzleRow.publish_date !== null &&
          puzzleRow.publish_date < today);
      const parsedPuzzle = puzzleSchema.safeParse(puzzleRow.payload);
      if (!isAvailable || !parsedPuzzle.success) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      return {
        ok: true,
        data: loadedFriendChallengeSchema.parse({
          ...header,
          game: "word_connections",
          creatorMetrics: metrics.data,
          puzzle: parsedPuzzle.data,
          session_token:
            userId !== null
              ? createGameSessionToken({
                  userId,
                  game: "word_connections",
                  puzzleId: puzzleRow.id,
                })
              : null,
        }),
      };
    }

    case "sudoku": {
      const metrics = sudokuDuelMetricsSchema.safeParse(row.creator_metrics);
      const duelRef = parseSudokuDuelRef(row.seed_or_puzzle_id);
      if (!metrics.success || duelRef === null) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      const generated = generateSeededSudoku(duelRef.size, duelRef.seed);
      const challengeToken = createSudokuChallengeToken({
        userId,
        size: generated.size,
        solution: generated.solution,
      });

      let canRecordXp = false;
      let remainingToUnlock: number | null = null;

      if (duelRef.size === 4) {
        canRecordXp = userId !== null;
      } else if (userId !== null) {
        const { data: solvesData } = await client.rpc("get_sudoku_solves", {
          p_user_id: userId,
        });
        const parsedSolves = z
          .strictObject({
            "4": z.number().int().min(0),
            "6": z.number().int().min(0),
            "9": z.number().int().min(0),
          })
          .safeParse(solvesData);
        if (parsedSolves.success) {
          const unlocks = resolveSudokuUnlocks({
            4: parsedSolves.data["4"],
            6: parsedSolves.data["6"],
            9: parsedSolves.data["9"],
          });
          canRecordXp = unlocks.unlocked[duelRef.size];
          if (!canRecordXp) {
            remainingToUnlock =
              duelRef.size === 6
                ? Math.max(0, 3 - parsedSolves.data["4"])
                : Math.max(0, 3 - parsedSolves.data["6"]);
          }
        }
      } else {
        remainingToUnlock = 3;
      }

      return {
        ok: true,
        data: loadedFriendChallengeSchema.parse({
          ...header,
          game: "sudoku",
          creatorMetrics: metrics.data,
          puzzle: {
            challenge_token: challengeToken,
            size: generated.size,
            payload: { givens: generated.givens },
          },
          canRecordXp,
          remainingToUnlock,
        }),
      };
    }

    case "logic_grid": {
      const metrics = logicGridDuelMetricsSchema.safeParse(row.creator_metrics);
      const puzzleId = Number(row.seed_or_puzzle_id);
      if (!metrics.success || !Number.isSafeInteger(puzzleId) || puzzleId <= 0) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      const { data: logicRow, error: logicError } = await client
        .from("logic_puzzles")
        .select("id, size, payload")
        .eq("id", puzzleId)
        .eq("status", "approved")
        .maybeSingle();

      const parsedSize = logicSizeSchema.safeParse(logicRow?.size);
      const parsedPayload = logicPayloadSchema.safeParse(logicRow?.payload);
      if (
        logicError ||
        logicRow === null ||
        !parsedSize.success ||
        !parsedPayload.success
      ) {
        return { ok: false, code: "PUZZLE_UNAVAILABLE" };
      }

      return {
        ok: true,
        data: loadedFriendChallengeSchema.parse({
          ...header,
          game: "logic_grid",
          creatorMetrics: metrics.data,
          puzzle: {
            id: logicRow.id,
            size: parsedSize.data,
            payload: parsedPayload.data,
          },
        }),
      };
    }
  }
}

export async function loadBlitzDuelQuestions(options: {
  readonly client: SupabaseClient<Database>;
  readonly code: string;
}): Promise<
  | {
      readonly ok: true;
      readonly questionIds: number[];
      readonly questions: readonly DrawnBlitzQuestion[];
    }
  | { readonly ok: false; readonly code: GameErrorCode }
> {
  const { client, code } = options;
  const parsedCode = friendChallengeCodeSchema.safeParse(code);
  if (!parsedCode.success) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const { data, error } = await client.rpc("get_friend_challenge", {
    p_code: parsedCode.data,
  });

  if (error) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (data === null) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const row = storedChallengeRowSchema.safeParse(data);
  if (!row.success) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (row.data.expired) {
    return { ok: false, code: "CHALLENGE_EXPIRED" };
  }
  if (row.data.game !== "speed_blitz") {
    return { ok: false, code: "INVALID_PAYLOAD" };
  }

  const config = blitzPayloadConfigSchema.safeParse(row.data.payload);
  if (!config.success) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const { data: questionsData, error: questionsError } = await client.rpc(
    "get_blitz_questions_by_ids",
    {
      p_ids: config.data.question_ids,
    },
  );

  if (questionsError || !Array.isArray(questionsData) || questionsData.length === 0) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  const sanitized: DrawnBlitzQuestion[] = [];

  for (const item of questionsData) {
    const parsed = z
      .strictObject({
        id: z.number().int().positive(),
        tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        payload: z.unknown(),
      })
      .safeParse(item);
    if (!parsed.success) {
      continue;
    }
    sanitized.push({
      id: parsed.data.id,
      tier: parsed.data.tier,
      payload: sanitizeBlitzQuestionPayload(parsed.data.payload),
    });
  }

  if (sanitized.length === 0) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  return {
    ok: true,
    questionIds: sanitized.map((item) => item.id),
    questions: sanitized,
  };
}

export async function verifyFriendChallengeSubmission(options: {
  readonly client: SupabaseClient<Database>;
  readonly code: string;
  readonly userId: string | null;
  readonly input: VerifyFriendChallengeRequest;
}): Promise<
  | { readonly ok: true; readonly valid: boolean }
  | { readonly ok: false; readonly code: GameErrorCode }
> {
  const { client, code, userId, input } = options;
  const parsedCode = friendChallengeCodeSchema.safeParse(code);
  if (!parsedCode.success) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const { data, error } = await client.rpc("get_friend_challenge", {
    p_code: parsedCode.data,
  });

  if (error) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (data === null) {
    return { ok: false, code: "CHALLENGE_NOT_FOUND" };
  }

  const row = storedChallengeRowSchema.safeParse(data);
  if (!row.success) {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
  if (row.data.expired) {
    return { ok: false, code: "CHALLENGE_EXPIRED" };
  }
  if (row.data.game !== input.game) {
    return { ok: false, code: "INVALID_PAYLOAD" };
  }

  if (input.game === "sudoku") {
    const tokenPayload = verifySudokuChallengeToken(input.challenge_token, {
      expectedUserId: userId,
    });
    if (tokenPayload === null) {
      return { ok: false, code: "INVALID_PAYLOAD" };
    }
    return {
      ok: true,
      valid: verifySudokuChallengeSolution(tokenPayload, input.solution),
    };
  }

  if (String(input.puzzle_id) !== row.data.seed_or_puzzle_id) {
    return { ok: false, code: "INVALID_PAYLOAD" };
  }

  const { data: logicRow, error: logicError } = await client
    .from("logic_puzzles")
    .select("solution")
    .eq("id", input.puzzle_id)
    .eq("status", "approved")
    .maybeSingle();

  if (logicError || logicRow === null) {
    return { ok: false, code: "PUZZLE_UNAVAILABLE" };
  }

  return {
    ok: true,
    valid: sameJsonPayload(input.mapping, logicRow.solution),
  };
}
