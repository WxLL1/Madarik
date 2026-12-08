import { z } from "zod";

import {
  verifyDailyLogicSolution,
  verifyDailyLogicSolutionById,
  verifyDailySudokuSolution,
} from "@/lib/api/daily-server";
import { dailyVerifySchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { getSession } from "@/lib/auth-session";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const DAILY_VERIFY_RATE_LIMIT_MAX_REQUESTS = 30;
const verifyRateLimiter = new DistributedRateLimiter(
  "daily_verify",
  DAILY_VERIFY_RATE_LIMIT_MAX_REQUESTS,
  60_000,
);

export const dailyVerifyResponseSchema = z.strictObject({
  valid: z.boolean(),
});

/**
 * POST /api/games/daily/verify — validates a completed Sudoku or Logic Grid
 * stage within today's daily puzzle without exposing the solution to browsers.
 * Available to both signed-in users and guests under IP rate limiting.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await getSession();
  const userId = session?.user?.id ?? null;
  const rateLimit = await verifyRateLimiter.consume(
    userId ? `user:${userId}` : `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(dailyVerifySchema, request);
  if (!body.ok) {
    return body.response;
  }

  const today = getRiyadhToday(new Date());

  if (body.data.game === "sudoku") {
    const valid = verifyDailySudokuSolution(
      today,
      body.data.stageIndex,
      body.data.difficulty,
      body.data.grid,
    );
    return createGameSuccessResponse(dailyVerifyResponseSchema.parse({ valid }));
  }

  const client = createSupabaseServiceRoleClient();
  let cachedPuzzleId: number | null = null;
  try {
    const { MADARIK_LAUNCH_DATE } = getServerEnv();
    const number = getPuzzleNumber(MADARIK_LAUNCH_DATE, today);
    const bundle = await getCachedDailyBundle(today, number);
    const stage = bundle.stages[body.data.stageIndex];
    if (stage?.game === "logic_grid" && stage.difficulty === body.data.difficulty) {
      cachedPuzzleId = stage.puzzleId;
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

  const checked =
    cachedPuzzleId !== null
      ? await verifyDailyLogicSolutionById(client, cachedPuzzleId, body.data.mapping)
      : await verifyDailyLogicSolution(
          client,
          today,
          body.data.stageIndex,
          body.data.difficulty,
          body.data.mapping,
        );
  if (!checked.ok) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  return createGameSuccessResponse(
    dailyVerifyResponseSchema.parse({ valid: checked.valid }),
  );
}
