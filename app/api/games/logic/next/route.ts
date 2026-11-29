import { z } from "zod";

import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { logicSizeSchema } from "@/lib/api/game-payloads";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";
import { shuffle } from "@/lib/game/shuffle";

const bankPuzzleRowSchema = z.strictObject({
  id: z.number().int().positive(),
  size: z.number().int(),
  payload: z.unknown(),
});

const solvedRowSchema = z.object({
  payload: z.record(z.string(), z.unknown()),
});

/**
 * GET /api/games/logic/next?size=3|4 — serves one approved unsolved logic
 * puzzle without its solution (PRD §5.13). The size filter is optional: with
 * none, any unsolved approved puzzle is served. When the unsolved pool is
 * exhausted, a random already-solved puzzle is served with a repeat flag.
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

  // The size param is optional; an absent value serves any size.
  const sizeParam = new URL(request.url).searchParams.get("size");
  const size = sizeParam === null ? null : logicSizeSchema.safeParse(sizeParam);
  if (size !== null && !size.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const client = createSupabaseServiceRoleClient();

  const bankResult = await client
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("status", "approved")
    .in("size", size === null ? [3, 4] : [Number(size.data)]);

  if (bankResult.error) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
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
    .eq("game", "logic_grid");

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
