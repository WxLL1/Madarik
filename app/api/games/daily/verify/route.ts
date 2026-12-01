import { z } from "zod";

import {
  verifyDailyLogicSolution,
  verifyDailySudokuSolution,
} from "@/lib/api/daily-server";
import { dailyVerifySchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const DAILY_VERIFY_RATE_LIMIT_MAX_REQUESTS = 30;
const verifyRateLimiter = new FixedWindowRateLimiter(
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
  const rateLimit = verifyRateLimiter.consume(getRateLimitKey(request.headers));
  if (!rateLimit.allowed) {
    return createGameErrorResponse("RATE_LIMITED");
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
  const checked = await verifyDailyLogicSolution(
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
