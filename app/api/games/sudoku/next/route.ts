import { z } from "zod";

import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  parseGameQuery,
  withGameRoute,
} from "@/lib/api/game-service";
import { sudokuSizeSchema } from "@/lib/api/game-payloads";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";
import { resolveSudokuUnlocks } from "@/lib/progression/adaptive";
import { shuffle } from "@/lib/game/shuffle";

const bankPuzzleRowSchema = z.strictObject({
  id: z.number().int().positive(),
  size: z.number().int(),
  payload: z.unknown(),
});

const solvedRowSchema = z.object({
  payload: z.record(z.string(), z.unknown()),
});

const solveCountRowSchema = z.strictObject({
  mode: z.string().nullable(),
});

/**
 * GET /api/games/sudoku/next?size=4|6|9 — serves one approved unsolved puzzle
 * of an unlocked size, without its solution (PRD §5.12). When the unsolved
 * pool is exhausted, a random already-solved puzzle is served with an honest
 * repeat flag.
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const size = parseGameQuery(sudokuSizeSchema, request, "size");
  if (!size.ok) {
    return size.response;
  }

  const client = createSupabaseServiceRoleClient();

  const [solveCountRows, bankResult] = await Promise.all([
    client
      .from("game_results")
      .select("mode")
      .eq("user_id", session.userId)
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

  const solveCounts = (solveCountRows.data ?? []).flatMap((row) => {
    const parsed = solveCountRowSchema.safeParse(row);
    return parsed.success ? [parsed.data.mode ?? ""] : [];
  });
  const solves = { 4: 0, 6: 0, 9: 0 } as Record<"4" | "6" | "9", number>;
  for (const mode of solveCounts) {
    if (mode === "4" || mode === "6" || mode === "9") {
      solves[mode] += 1;
    }
  }

  const unlocks = resolveSudokuUnlocks(solves);
  if (!unlocks.unlocked[size.data]) {
    return createGameErrorResponse("ADAPTIVE_LOCKED", {
      remainingToNext: unlocks.remainingToNext ?? 0,
    });
  }

  const bank = (bankResult.data ?? []).flatMap((row) => {
    const parsed = bankPuzzleRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });

  if (bank.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const solved = await client
    .from("game_results")
    .select("payload")
    .eq("user_id", session.userId)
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
  });
}
