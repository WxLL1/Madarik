import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import { logicSubmitSchema } from "@/lib/api/game-payloads";
import { sameJsonPayload } from "@/lib/api/canonical-json";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const storedPuzzleRowSchema = z.strictObject({
  size: z.number().int(),
  solution: z.unknown(),
});

/**
 * POST /api/games/logic/submit — the association mapping is accepted only when
 * it equals the stored unique solution (PRD §5.13); anything else is rejected
 * without a reward. The progression write goes through record_game_result,
 * which re-checks the puzzle server-side.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const body = await parseGameBody(logicSubmitSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client
    .from("logic_puzzles")
    .select("size, solution")
    .eq("id", body.data.puzzle_id)
    .maybeSingle();

  if (error) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const row = storedPuzzleRowSchema.safeParse(data);
  if (!row.success || data === null) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  if (!sameJsonPayload(body.data.mapping, row.data.solution)) {
    return createGameErrorResponse("SOLUTION_MISMATCH");
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "logic_grid",
    mode: String(row.data.size),
    payload: { puzzle_id: body.data.puzzle_id },
    score: 0,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
