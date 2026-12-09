import { connection } from "next/server";

import {
  verifyFriendChallengeRequestSchema,
  verifyFriendChallengeResponseSchema,
} from "@/lib/api/friend-challenges-schemas";
import { verifyFriendChallengeSubmission } from "@/lib/api/friend-challenges-server";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getSession } from "@/lib/auth-session";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const verifyChallengeRateLimiter = new DistributedRateLimiter(
  "challenges_verify",
  30,
  60_000,
);

/**
 * POST /api/challenges/[code]/verify — server-side answer verification for
 * Sudoku and Logic Grid duels when the challenger is a guest or has not yet
 * unlocked the requested Sudoku grid size (keeps ADAPTIVE_LOCKED intact).
 */
export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
): Promise<Response> {
  return withGameRoute(
    () => handlePOST(request, context),
    "/api/challenges/[code]/verify",
  );
}

async function handlePOST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
): Promise<Response> {
  await connection();

  const session = await getSession();
  const userId = session?.user.id ?? null;

  const rateLimit = await verifyChallengeRateLimiter.consume(
    userId !== null ? `user:${userId}` : `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(verifyFriendChallengeRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { code } = await context.params;
  const client = createSupabaseServiceRoleClient();
  const checked = await verifyFriendChallengeSubmission({
    client,
    code,
    userId,
    input: body.data,
  });

  if (!checked.ok) {
    return createGameErrorResponse(checked.code);
  }

  return createGameSuccessResponse(
    verifyFriendChallengeResponseSchema.parse({ valid: checked.valid }),
  );
}
