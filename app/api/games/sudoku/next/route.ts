import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameQuery,
  withGameRoute,
} from "@/lib/api/game-service";
import { sudokuSizeSchema } from "@/lib/api/game-payloads";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { fetchSudokuNextForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import type { SudokuSize } from "@/lib/game/sudoku";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new DistributedRateLimiter(
  "sudoku_next_guest",
  SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);
const userNextRateLimiter = new DistributedRateLimiter(
  "sudoku_next_user",
  60,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

/**
 * GET /api/games/sudoku/next?size=4|6|9 — generates one unique-solution puzzle
 * on demand on the server (PRD §5.12), returning an HMAC-signed challenge_token
 * without exposing the solution. Guests play 4×4 under IP rate limiting with
 * zero Supabase queries; signed-in players verify size unlocks from game_results
 * only (zero reads or writes to sudoku_puzzles).
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const size = parseGameQuery(sudokuSizeSchema, request, "size");
  if (!size.ok) {
    return size.response;
  }

  const requestedSize = Number(size.data) as SudokuSize;
  const session = await getSession();
  const userId = session?.user.id ?? null;

  if (userId === null) {
    const rateLimit = await guestNextRateLimiter.consume(
      `ip:${getRateLimitKey(request.headers)}`,
    );
    if (!rateLimit.allowed) {
      return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
    }
  } else {
    const rateLimit = await userNextRateLimiter.consume(`user:${userId}`);
    if (!rateLimit.allowed) {
      return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
    }
  }

  const result = await fetchSudokuNextForUser({
    userId,
    requestedSize,
    getClient: createSupabaseServiceRoleClient,
  });

  if (!result.ok) {
    return result.code === "ADAPTIVE_LOCKED"
      ? createGameErrorResponse("ADAPTIVE_LOCKED", {
          remainingToNext: result.remainingToNext,
        })
      : createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  return createGameSuccessResponse(result.data);
}
