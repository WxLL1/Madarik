import { z } from "zod";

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
import { sudokuNextResponseSchema, type SudokuUnlocksSummary } from "@/lib/api/sudoku";
import { createSudokuChallengeToken } from "@/lib/api/sudoku-challenge-token";
import { getSession } from "@/lib/auth-session";
import type { SudokuSize } from "@/lib/game/sudoku";
import { generateUniqueSudoku } from "@/lib/game/sudoku-generator";
import { resolveSudokuUnlocks, type SudokuSolves } from "@/lib/progression/adaptive";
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

const sudokuSolvesRpcSchema = z.strictObject({
  "4": z.number().int().min(0),
  "6": z.number().int().min(0),
  "9": z.number().int().min(0),
});

function toUnlocksSummary(solves: SudokuSolves): {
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

  let userId: string | null = null;
  let solves: { 4: number; 6: number; 9: number } = { 4: 0, 6: 0, 9: 0 };

  if (session === null) {
    const rateLimit = await guestNextRateLimiter.consume(
      `ip:${getRateLimitKey(request.headers)}`,
    );
    if (!rateLimit.allowed) {
      return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
    }
  } else {
    userId = session.user.id;
    const rateLimit = await userNextRateLimiter.consume(`user:${userId}`);
    if (!rateLimit.allowed) {
      return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
    }
    const client = createSupabaseServiceRoleClient();
    const { data, error } = await client.rpc("get_sudoku_solves", {
      p_user_id: userId,
    });

    if (error) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const parsedSolves = sudokuSolvesRpcSchema.safeParse(data);
    if (!parsedSolves.success) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    solves = {
      4: parsedSolves.data["4"],
      6: parsedSolves.data["6"],
      9: parsedSolves.data["9"],
    };
  }

  const { unlocked, summary } = toUnlocksSummary(solves);
  if (!unlocked[requestedSize]) {
    return createGameErrorResponse("ADAPTIVE_LOCKED", {
      remainingToNext: summary.remainingToNext ?? 0,
    });
  }

  const generated = generateUniqueSudoku(requestedSize);
  const challengeToken = createSudokuChallengeToken({
    userId,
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

  return createGameSuccessResponse(payload);
}
