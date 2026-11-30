import { z } from "zod";

import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  parseGameQuery,
  withGameRoute,
} from "@/lib/api/game-service";
import { sudokuSizeSchema } from "@/lib/api/game-payloads";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  sudokuNextPuzzleSchema,
  type SudokuNextPuzzle,
  type SudokuUnlocksSummary,
} from "@/lib/api/sudoku";
import { getSession } from "@/lib/auth-session";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";
import { resolveSudokuUnlocks, type SudokuSolves } from "@/lib/progression/adaptive";
import { shuffle } from "@/lib/game/shuffle";

export const SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new FixedWindowRateLimiter(
  SUDOKU_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const solvedRowSchema = z.object({
  payload: z.record(z.string(), z.unknown()),
});

const solveCountRowSchema = z.strictObject({
  mode: z.string().nullable(),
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

function parseApprovedBank(rows: unknown[] | null): SudokuNextPuzzle[] {
  return (rows ?? []).flatMap((row) => {
    const parsed = sudokuNextPuzzleSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * GET /api/games/sudoku/next?size=4|6|9 — serves one approved puzzle of an
 * unlocked size, without its solution (PRD §5.12). Signed-in players get
 * server unlock checks and unsolved-pool preference (with an honest repeat flag
 * when exhausted); guests play 4×4 instantly from the approved bank under an
 * IP rate limit while 6×6 and 9×9 remain ADAPTIVE_LOCKED (PRD §5.6).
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

  const session = await getSession();

  if (session === null) {
    const rateLimit = guestNextRateLimiter.consume(getRateLimitKey(request.headers));
    if (!rateLimit.allowed) {
      return createGameErrorResponse("RATE_LIMITED");
    }

    const { unlocked, summary } = toUnlocksSummary({ 4: 0, 6: 0, 9: 0 });
    if (!unlocked[size.data]) {
      return createGameErrorResponse("ADAPTIVE_LOCKED", {
        remainingToNext: summary.remainingToNext ?? 0,
      });
    }

    const client = createSupabaseServiceRoleClient();
    const bankResult = await client
      .from("sudoku_puzzles")
      .select("id, size, payload")
      .eq("size", Number(size.data))
      .eq("status", "approved");

    if (bankResult.error) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const bank = parseApprovedBank(bankResult.data);
    if (bank.length === 0) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const puzzle = shuffle(bank)[0];
    return createGameSuccessResponse({
      puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
      repeat: false,
      unlocks: summary,
    });
  }

  const userId = session.user.id;
  const client = createSupabaseServiceRoleClient();

  const [solveCountRows, bankResult] = await Promise.all([
    client
      .from("game_results")
      .select("mode")
      .eq("user_id", userId)
      .eq("game", "sudoku"),
    client
      .from("sudoku_puzzles")
      .select("id, size, payload")
      .eq("size", Number(size.data))
      .eq("status", "approved"),
  ]);

  if (solveCountRows.error || bankResult.error) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const solves: { 4: number; 6: number; 9: number } = { 4: 0, 6: 0, 9: 0 };
  for (const row of solveCountRows.data ?? []) {
    const parsed = solveCountRowSchema.safeParse(row);
    const mode = parsed.success ? parsed.data.mode : null;
    if (mode === "4" || mode === "6" || mode === "9") {
      solves[mode] += 1;
    }
  }

  const { unlocked, summary } = toUnlocksSummary(solves);
  if (!unlocked[size.data]) {
    return createGameErrorResponse("ADAPTIVE_LOCKED", {
      remainingToNext: summary.remainingToNext ?? 0,
    });
  }

  const bank = parseApprovedBank(bankResult.data);
  if (bank.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const solved = await client
    .from("game_results")
    .select("payload")
    .eq("user_id", userId)
    .eq("game", "sudoku")
    .eq("mode", size.data);

  if (solved.error) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const solvedIds = new Set(
    (solved.data ?? []).flatMap((row) => {
      const parsed = solvedRowSchema.safeParse(row);
      const puzzleId = parsed.success ? parsed.data.payload.puzzle_id : undefined;

      return typeof puzzleId === "number" || typeof puzzleId === "string"
        ? [String(puzzleId)]
        : [];
    }),
  );

  const unsolved = bank.filter((puzzle) => !solvedIds.has(String(puzzle.id)));
  const pool = unsolved.length > 0 ? unsolved : bank;
  const puzzle = shuffle(pool)[0];

  return createGameSuccessResponse({
    puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
    repeat: unsolved.length === 0,
    unlocks: summary,
  });
}
