import { connection } from "next/server";

import {
  gameSessionStartResponseSchema,
  gameSessionStartSchema,
} from "@/lib/api/game-payloads";
import {
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { createGameSessionToken } from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";

const sessionStartRateLimiter = new DistributedRateLimiter(
  "game_session_start",
  30,
  60_000,
);

/**
 * POST /api/games/session/start — issues a short-lived, HMAC-SHA256 signed
 * session token for client-scored standalone games (`matrix`, `n_back`,
 * `reverse_recall`) binding the user, game key, nonce, and start timestamp.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/session/start");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await sessionStartRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(gameSessionStartSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const sessionToken = createGameSessionToken({
    userId: session.userId,
    game: body.data.game,
  });

  return createGameSuccessResponse(
    gameSessionStartResponseSchema.parse({ session_token: sessionToken }),
  );
}
