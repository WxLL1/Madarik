import { connection } from "next/server";

import { createFriendChallengeOnServer } from "@/lib/api/friend-challenges-server";
import { createFriendChallengeRequestSchema } from "@/lib/api/friend-challenges-schemas";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getSession } from "@/lib/auth-session";
import { publicEnv } from "@/lib/env";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const createChallengeUserLimiter = new DistributedRateLimiter(
  "challenges_create_user",
  20,
  60_000,
);
const createChallengeGuestLimiter = new DistributedRateLimiter(
  "challenges_create_guest",
  10,
  60_000,
);

/**
 * POST /api/challenges — verifies a finished Speed Blitz, Word Connections,
 * Sudoku, or Logic Grid result and generates a 7-day shareable duel link
 * (/c/[code]) using the exact same puzzle or question stream (E9.1).
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/challenges");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await getSession();
  const userId = session?.user.id ?? null;

  const rateLimit =
    userId !== null
      ? await createChallengeUserLimiter.consume(`user:${userId}`)
      : await createChallengeGuestLimiter.consume(
          `ip:${getRateLimitKey(request.headers)}`,
        );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(createFriendChallengeRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const created = await createFriendChallengeOnServer({
    client,
    userId,
    fallbackUserName: session?.user.name ?? null,
    input: body.data,
    siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
  });

  if (!created.ok) {
    return createGameErrorResponse(created.code);
  }

  return createGameSuccessResponse(created.data);
}
