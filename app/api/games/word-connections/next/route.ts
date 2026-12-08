import { connection } from "next/server";
import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { createGameSessionToken } from "@/lib/api/game-session-token";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { fetchCachedWordConnectionsNextForUser } from "@/lib/api/user-state-server";
import { wordConnectionsNextResponseSchema } from "@/lib/api/word-connections";
import { getSession } from "@/lib/auth-session";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { puzzleSchema } from "@/lib/game/schemas";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const WORD_CONNECTIONS_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new DistributedRateLimiter(
  "word_connections_next_guest",
  WORD_CONNECTIONS_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);
const userNextRateLimiter = new DistributedRateLimiter(
  "word_connections_next_user",
  60,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const wordConnectionsNextRpcSchema = z.strictObject({
  puzzle: z.strictObject({
    id: z.uuid(),
    payload: puzzleSchema,
  }),
  repeat: z.boolean(),
  solved_count: z.number().int().min(0),
  total_count: z.number().int().min(1),
});

const excludeQuerySchema = z.uuid();

/**
 * GET /api/games/word-connections/next — serves an approved Word Connections
 * puzzle from the bank (`usage = 'bank'`) or past daily puzzles (`publish_date < today`)
 * via a single SQL RPC without leaking today's or future daily puzzles.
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
  const rateLimit = session
    ? await userNextRateLimiter.consume(`user:${session.user.id}`)
    : await guestNextRateLimiter.consume(`ip:${getRateLimitKey(request.headers)}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const today = getRiyadhToday(new Date());
  const serviceClient = createSupabaseServiceRoleClient();

  let cached = null;
  let cacheServed = false;
  try {
    cached = await fetchCachedWordConnectionsNextForUser({
      client: serviceClient,
      userId: session?.user.id ?? null,
      today,
      excludeId,
    });
    cacheServed = true;
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      throw error;
    }
    // Fall back to direct RPC when Next cache store is unavailable in unit tests.
  }

  if (cacheServed) {
    if (cached === null) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }
    return createGameSuccessResponse(wordConnectionsNextResponseSchema.parse(cached));
  }

  const { data, error } = await serviceClient.rpc("get_word_connections_next", {
    p_user_id: session?.user.id ?? null,
    p_today: today,
    p_exclude_id: excludeId,
  });

  if (error || data === null) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const parsed = wordConnectionsNextRpcSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const userId = session?.user.id ?? null;
  return createGameSuccessResponse(
    wordConnectionsNextResponseSchema.parse({
      puzzle: parsed.data.puzzle,
      repeat: parsed.data.repeat,
      solvedCount: parsed.data.solved_count,
      totalCount: parsed.data.total_count,
      session_token:
        userId !== null
          ? createGameSessionToken({
              userId,
              game: "word_connections",
              puzzleId: parsed.data.puzzle.id,
            })
          : null,
    }),
  );
}
