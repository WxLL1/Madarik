import { z } from "zod";

import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { logicSizeSchema } from "@/lib/api/game-payloads";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  logicNextPuzzleSchema,
  type LogicCatalogItem,
  type LogicNextPuzzle,
} from "@/lib/api/logic";
import { getSession } from "@/lib/auth-session";
import { shuffle } from "@/lib/game/shuffle";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new FixedWindowRateLimiter(
  LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const solvedRowSchema = z.object({
  payload: z.record(z.string(), z.unknown()),
});

const requestedIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0);

function parseApprovedBank(rows: unknown[] | null): LogicNextPuzzle[] {
  return (rows ?? []).flatMap((row) => {
    const parsed = logicNextPuzzleSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

function buildCatalog(
  bank: readonly LogicNextPuzzle[],
  solvedIds: ReadonlySet<string>,
): LogicCatalogItem[] {
  return [...bank]
    .sort((left, right) => left.size - right.size || left.id - right.id)
    .map((puzzle) => ({
      id: puzzle.id,
      size: puzzle.size,
      title: puzzle.payload.title,
      solved: solvedIds.has(String(puzzle.id)),
    }));
}

/**
 * GET /api/games/logic/next?size=3|4&id=N — serves an approved logic puzzle
 * without its solution (PRD §5.13) plus the approved catalog for the puzzle
 * picker. Signed-in players prefer unsolved puzzles and see solved indicators;
 * guests play instantly under an IP rate limit (PRD §5.6).
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const searchParams = new URL(request.url).searchParams;

  const sizeParam = searchParams.get("size");
  const parsedSize = sizeParam === null ? null : logicSizeSchema.safeParse(sizeParam);
  if (parsedSize !== null && !parsedSize.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }
  const requestedSize = parsedSize === null ? null : Number(parsedSize.data);

  const idParam = searchParams.get("id");
  const parsedId = idParam === null ? null : requestedIdSchema.safeParse(idParam);
  if (parsedId !== null && !parsedId.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }
  const requestedId = parsedId === null ? null : parsedId.data;

  const session = await getSession();

  if (session === null) {
    const rateLimit = guestNextRateLimiter.consume(getRateLimitKey(request.headers));
    if (!rateLimit.allowed) {
      return createGameErrorResponse("RATE_LIMITED");
    }
  }

  const client = createSupabaseServiceRoleClient();
  const bankResult = await client
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("status", "approved");

  if (bankResult.error) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const bank = parseApprovedBank(bankResult.data);
  if (bank.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const solvedIds = new Set<string>();
  if (session !== null) {
    const solved = await client
      .from("game_results")
      .select("payload")
      .eq("user_id", session.user.id)
      .eq("game", "logic_grid");

    if (solved.error) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    for (const row of solved.data ?? []) {
      const parsed = solvedRowSchema.safeParse(row);
      const puzzleId = parsed.success ? parsed.data.payload.puzzle_id : undefined;
      if (typeof puzzleId === "number" || typeof puzzleId === "string") {
        solvedIds.add(String(puzzleId));
      }
    }
  }

  const catalog = buildCatalog(bank, solvedIds);

  if (requestedId !== null) {
    const selected = bank.find((puzzle) => puzzle.id === requestedId);
    if (
      selected === undefined ||
      (requestedSize !== null && selected.size !== requestedSize)
    ) {
      return createGameErrorResponse("INVALID_PAYLOAD");
    }

    return createGameSuccessResponse({
      puzzle: { id: selected.id, size: selected.size, payload: selected.payload },
      repeat: session !== null && solvedIds.has(String(selected.id)),
      catalog,
    });
  }

  const scoped =
    requestedSize === null
      ? bank
      : bank.filter((puzzle) => puzzle.size === requestedSize);

  if (scoped.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const unsolved = scoped.filter((puzzle) => !solvedIds.has(String(puzzle.id)));
  const pool = unsolved.length > 0 ? unsolved : scoped;
  const puzzle = shuffle(pool)[0]!;

  return createGameSuccessResponse({
    puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
    repeat: session !== null && unsolved.length === 0,
    catalog,
  });
}
