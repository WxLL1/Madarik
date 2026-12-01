import { z } from "zod";

import type { SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { logicSizeSchema } from "@/lib/api/game-payloads";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  logicCatalogItemSchema,
  logicNextPuzzleSchema,
  type LogicCatalogItem,
  type LogicNextPuzzle,
} from "@/lib/api/logic";
import { getSession } from "@/lib/auth-session";
import { shuffle } from "@/lib/game/shuffle";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new FixedWindowRateLimiter(
  LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const requestedIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0);

type ApprovedPuzzleResult =
  | { readonly ok: true; readonly puzzle: LogicNextPuzzle | null }
  | { readonly ok: false };

async function fetchLogicCatalog(
  client: SupabaseClient<Database>,
  userId: string | null,
): Promise<LogicCatalogItem[] | null> {
  const { data, error } = await client.rpc("get_logic_catalog", {
    p_user_id: userId,
  });

  if (error || !Array.isArray(data)) {
    return null;
  }

  return data
    .flatMap((row) => {
      const parsed = logicCatalogItemSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .sort((left, right) => left.size - right.size || left.id - right.id);
}

async function fetchApprovedPuzzleById(
  client: SupabaseClient<Database>,
  puzzleId: number,
): Promise<ApprovedPuzzleResult> {
  const { data, error } = await client
    .from("logic_puzzles")
    .select("id, size, payload")
    .eq("id", puzzleId)
    .eq("status", "approved")
    .maybeSingle();

  if (error) {
    return { ok: false };
  }

  if (data === null) {
    return { ok: true, puzzle: null };
  }

  const parsed = logicNextPuzzleSchema.safeParse(data);
  return {
    ok: true,
    puzzle: parsed.success ? parsed.data : null,
  };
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

  const userId = session?.user.id ?? null;
  const client = createSupabaseServiceRoleClient();

  if (requestedId !== null) {
    const [catalog, puzzleResult] = await Promise.all([
      fetchLogicCatalog(client, userId),
      fetchApprovedPuzzleById(client, requestedId),
    ]);

    if (catalog === null || !puzzleResult.ok || catalog.length === 0) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const catalogEntry = catalog.find((item) => item.id === requestedId);
    if (
      catalogEntry === undefined ||
      (requestedSize !== null && catalogEntry.size !== requestedSize)
    ) {
      return createGameErrorResponse("INVALID_PAYLOAD");
    }

    const selected = puzzleResult.puzzle;
    if (
      selected === null ||
      (requestedSize !== null && selected.size !== requestedSize)
    ) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    return createGameSuccessResponse({
      puzzle: { id: selected.id, size: selected.size, payload: selected.payload },
      repeat: userId !== null && catalogEntry.solved,
      catalog,
    });
  }

  const catalog = await fetchLogicCatalog(client, userId);
  if (catalog === null || catalog.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const scoped =
    requestedSize === null
      ? catalog
      : catalog.filter((item) => item.size === requestedSize);

  if (scoped.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const unsolved = scoped.filter((item) => !item.solved);
  const pool = unsolved.length > 0 ? unsolved : scoped;
  const chosen = shuffle(pool)[0]!;

  const puzzleResult = await fetchApprovedPuzzleById(client, chosen.id);
  if (!puzzleResult.ok || puzzleResult.puzzle === null) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const puzzle = puzzleResult.puzzle;
  return createGameSuccessResponse({
    puzzle: { id: puzzle.id, size: puzzle.size, payload: puzzle.payload },
    repeat: userId !== null && unsolved.length === 0,
    catalog,
  });
}
