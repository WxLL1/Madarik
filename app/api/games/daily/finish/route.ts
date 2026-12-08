import {
  verifyDailyLogicSolution,
  verifyDailyLogicSolutionById,
  verifyDailySudokuSolution,
} from "@/lib/api/daily-server";
import { dailyFinishRequestSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResultWithSessionToken,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  getDailyStagesMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { getServerEnv } from "@/lib/env.server";
import {
  DAILY_STAGE_COUNT,
  isValidDailyBundleFinish,
  stripDailyStageProofs,
} from "@/lib/game/daily-bundle";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const dailyFinishRateLimiter = new DistributedRateLimiter("daily_finish", 6, 60_000);

/**
 * POST /api/games/daily/finish: validates the completed 6-stage bundle against
 * today's deterministic plan and server-verified Sudoku / Logic Grid solutions,
 * stores `daily_puzzle` once per Riyadh day via record_game_result, and cleans up
 * the draft row.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/daily/finish");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await dailyFinishRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(dailyFinishRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const today = getRiyadhToday(new Date());
  const verifiedToken = verifyGameSessionToken(body.data.session_token, {
    expectedUserId: session.userId,
    expectedGame: "daily_puzzle",
    expectedDay: today,
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const strippedStages = stripDailyStageProofs(body.data.stages);

  if (
    !isValidDailyBundleFinish(
      {
        outcome: body.data.outcome,
        stagesPassed: body.data.stages_passed,
        totalMistakes: body.data.total_mistakes,
        stages: strippedStages,
      },
      today,
    )
  ) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const minimumMs = getDailyStagesMinimumDurationMs(
    today,
    verifiedToken.draftCount ?? 0,
    DAILY_STAGE_COUNT,
    strippedStages,
  );
  if (!hasElapsedMinimumDuration(verifiedToken, minimumMs)) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const client = createSupabaseServiceRoleClient();

  for (const stage of body.data.stages) {
    if (!stage.passed) {
      continue;
    }
    if (stage.game === "sudoku") {
      if (
        stage.sudokuSolution === undefined ||
        !verifyDailySudokuSolution(
          today,
          stage.stageIndex,
          stage.difficulty,
          stage.sudokuSolution,
        )
      ) {
        return createGameErrorResponse("SOLUTION_MISMATCH");
      }
    } else if (stage.game === "logic_grid") {
      if (stage.logicSolution === undefined) {
        return createGameErrorResponse("SOLUTION_MISMATCH");
      }

      let cachedPuzzleId: number | null = null;
      try {
        const { MADARIK_LAUNCH_DATE } = getServerEnv();
        const number = getPuzzleNumber(MADARIK_LAUNCH_DATE, today);
        const bundle = await getCachedDailyBundle(today, number);
        const bundleStage = bundle.stages[stage.stageIndex];
        if (
          bundleStage?.game === "logic_grid" &&
          bundleStage.difficulty === stage.difficulty
        ) {
          cachedPuzzleId = bundleStage.puzzleId;
        }
      } catch (error) {
        if (process.env.NODE_ENV !== "test") {
          const message = error instanceof Error ? error.message : "";
          if (
            message.includes("DAILY_PUZZLE_NOT_FOUND") ||
            message.includes("DAILY_PUZZLE_UNAVAILABLE")
          ) {
            return createGameErrorResponse("PUZZLE_UNAVAILABLE");
          }
          throw error;
        }
        // Fallback to direct DB resolution when cache store is unavailable in unit tests.
      }

      const logicCheck =
        cachedPuzzleId !== null
          ? await verifyDailyLogicSolutionById(
              client,
              cachedPuzzleId,
              stage.logicSolution,
            )
          : await verifyDailyLogicSolution(
              client,
              today,
              stage.stageIndex,
              stage.difficulty,
              stage.logicSolution,
            );
      if (!logicCheck.ok) {
        return createGameErrorResponse("PUZZLE_UNAVAILABLE");
      }
      if (!logicCheck.valid) {
        return createGameErrorResponse("SOLUTION_MISMATCH");
      }
    }
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "daily_puzzle",
    mode: null,
    payload: {
      outcome: body.data.outcome,
      stages_passed: body.data.stages_passed,
      total_mistakes: body.data.total_mistakes,
      ...(body.data.elapsed_ms !== undefined
        ? { elapsed_ms: body.data.elapsed_ms }
        : {}),
      stages: strippedStages,
    },
    score: body.data.stages_passed,
    sessionToken: verifiedToken,
    client,
  });

  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
