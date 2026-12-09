import { connection } from "next/server";

import { loadFriendChallengeForPlayer } from "@/lib/api/friend-challenges-server";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getSession } from "@/lib/auth-session";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const getChallengeRateLimiter = new DistributedRateLimiter(
  "challenges_get",
  40,
  60_000,
);

/**
 * GET /api/challenges/[code] — returns the active duel challenge banner and
 * reproducible puzzle payload without ever exposing answers or solutions.
 */
export async function GET(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
): Promise<Response> {
  return withGameRoute(() => handleGET(request, context), "/api/challenges/[code]");
}

async function handleGET(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
): Promise<Response> {
  await connection();

  const session = await getSession();
  const userId = session?.user.id ?? null;

  const rateLimit = await getChallengeRateLimiter.consume(
    userId !== null ? `user:${userId}` : `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const { code } = await context.params;
  const client = createSupabaseServiceRoleClient();
  const loaded = await loadFriendChallengeForPlayer({
    client,
    code,
    userId,
  });

  if (!loaded.ok) {
    return createGameErrorResponse(loaded.code);
  }

  return createGameSuccessResponse(loaded.data);
}
