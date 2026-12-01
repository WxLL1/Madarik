import { connection } from "next/server";
import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { wordConnectionsNextResponseSchema } from "@/lib/api/word-connections";
import { getSession } from "@/lib/auth-session";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { puzzleSchema } from "@/lib/game/schemas";
import {
  createSupabaseReadClient,
  createSupabaseServiceRoleClient,
} from "@/lib/supabase.server";

export const WORD_CONNECTIONS_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new FixedWindowRateLimiter(
  WORD_CONNECTIONS_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const bankPuzzleRowSchema = z.strictObject({
  id: z.uuid(),
  payload: z.unknown(),
  usage: z.enum(["daily", "bank"]),
  publish_date: z.string().nullable(),
});

const solvedResultPayloadSchema = z.strictObject({
  puzzle_id: z.uuid(),
});

const excludeQuerySchema = z.uuid();

function pickRandomCandidate<T extends { readonly id: string }>(
  items: readonly T[],
  excludeId: string | null,
): T {
  const withoutExcluded =
    excludeId !== null && items.length > 1
      ? items.filter((item) => item.id !== excludeId)
      : items;
  const pool = withoutExcluded.length > 0 ? withoutExcluded : items;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/**
 * GET /api/games/word-connections/next — serves an approved Word Connections
 * puzzle from the bank (`usage = 'bank'`) or past daily puzzles (`publish_date < today`)
 * without leaking today's or future daily puzzles.
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const url = new URL(request.url);
  const rawExclude = url.searchParams.get("exclude");
  let excludeId: string | null = null;
  if (rawExclude !== null) {
    const parsedExclude = excludeQuerySchema.safeParse(rawExclude);
    if (!parsedExclude.success) {
      return createGameErrorResponse("INVALID_PAYLOAD");
    }
    excludeId = parsedExclude.data;
  }

  const session = await getSession();
  if (session === null) {
    const rateLimit = guestNextRateLimiter.consume(getRateLimitKey(request.headers));
    if (!rateLimit.allowed) {
      return createGameErrorResponse("RATE_LIMITED");
    }
  }

  const today = getRiyadhToday(new Date());
  const readClient = createSupabaseReadClient();
  const { data: puzzleRows, error: puzzlesError } = await readClient
    .from("puzzles")
    .select("id, payload, usage, publish_date")
    .eq("type", "word_connections")
    .eq("status", "approved");

  if (puzzlesError) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const available = (puzzleRows ?? []).flatMap((row) => {
    const parsedRow = bankPuzzleRowSchema.safeParse(row);
    if (!parsedRow.success) {
      return [];
    }
    const { usage, publish_date: publishDate } = parsedRow.data;
    const isEligible =
      usage === "bank" ||
      (usage === "daily" && publishDate !== null && publishDate < today);
    if (!isEligible) {
      return [];
    }
    const parsedPayload = puzzleSchema.safeParse(parsedRow.data.payload);
    if (!parsedPayload.success) {
      return [];
    }
    return [{ id: parsedRow.data.id, payload: parsedPayload.data }];
  });

  if (available.length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  let solvedIds = new Set<string>();
  if (session !== null) {
    const serviceClient = createSupabaseServiceRoleClient();
    const { data: solvedRows, error: solvedError } = await serviceClient
      .from("game_results")
      .select("payload")
      .eq("user_id", session.user.id)
      .eq("game", "word_connections")
      .eq("score", 1);

    if (solvedError) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const availableIdSet = new Set(available.map((item) => item.id));
    solvedIds = new Set(
      (solvedRows ?? []).flatMap((row) => {
        const parsed = solvedResultPayloadSchema.safeParse(
          (row as { payload?: unknown }).payload,
        );
        return parsed.success && availableIdSet.has(parsed.data.puzzle_id)
          ? [parsed.data.puzzle_id]
          : [];
      }),
    );
  }

  const unsolved = available.filter((item) => !solvedIds.has(item.id));
  const repeat = session !== null && unsolved.length === 0;
  const chosen = pickRandomCandidate(repeat ? available : unsolved, excludeId);

  return createGameSuccessResponse(
    wordConnectionsNextResponseSchema.parse({
      puzzle: chosen,
      repeat,
      solvedCount: solvedIds.size,
      totalCount: available.length,
    }),
  );
}
