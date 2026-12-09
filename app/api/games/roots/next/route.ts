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
import { rootsNextResponseSchema } from "@/lib/api/roots";
import { getSession } from "@/lib/auth-session";
import { selectRootsSessionEntries } from "@/lib/game/roots";
import { shuffle } from "@/lib/game/shuffle";

const excludeParamSchema = z
  .string()
  .regex(/^\d+(,\d+){0,11}$/)
  .transform((value) => value.split(",").map((item) => Number.parseInt(item, 10)));

const rootsNextGuestLimiter = new DistributedRateLimiter(
  "roots_next_guest",
  30,
  60_000,
);
const rootsNextUserLimiter = new DistributedRateLimiter(
  "roots_next_user",
  60,
  60_000,
);

/**
 * GET /api/games/roots/next — returns a 3-stage Arabic Roots & Derivation
 * bundle (difficulties 1 → 2 → 3) from the offline-curated bank and binds signed-in
 * sessions with a single-use HMAC session token.
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request), "/api/games/roots/next");
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const rawExclude = new URL(request.url).searchParams.get("exclude");
  let excludeIds: number[] = [];
  if (rawExclude !== null && rawExclude.trim().length > 0) {
    const parsedExclude = excludeParamSchema.safeParse(rawExclude.trim());
    if (!parsedExclude.success) {
      return createGameErrorResponse("INVALID_PAYLOAD");
    }
    excludeIds = parsedExclude.data;
  }

  const session = await getSession();
  const rateLimit = session
    ? await rootsNextUserLimiter.consume(`user:${session.user.id}`)
    : await rootsNextGuestLimiter.consume(`ip:${getRateLimitKey(request.headers)}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const entries = selectRootsSessionEntries(Math.random, excludeIds);
  const stages = entries.map((entry) => ({
    id: entry.id,
    difficulty: entry.difficulty,
    root: [...entry.root] as [string, string, string],
    meaning: entry.meaning,
    words: shuffle(
      [
        ...entry.derivatives.map((item) => item.word),
        ...entry.distractors.map((item) => item.word),
      ],
      Math.random,
    ),
    derivatives: entry.derivatives.map((item) => ({ ...item })),
    distractors: entry.distractors.map((item) => ({ ...item })),
  }));

  const sessionToken =
    session !== null
      ? createGameSessionToken({
          userId: session.user.id,
          game: "roots",
          rootIds: [entries[0].id, entries[1].id, entries[2].id],
        })
      : null;

  const validated = rootsNextResponseSchema.parse({
    stages,
    session_token: sessionToken,
  });

  return createGameSuccessResponse(validated);
}
