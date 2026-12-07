import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResultWithSessionToken,
  withGameRoute,
} from "@/lib/api/game-service";
import { nBackFinishRequestSchema } from "@/lib/api/game-payloads";
import {
  getNBackMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";

const nbackFinishRateLimiter = new DistributedRateLimiter("nback_finish", 6, 60_000);

export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/n-back/finish");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await nbackFinishRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(nBackFinishRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { session_token: sessionToken, ...payload } = body.data;
  const verifiedToken = verifyGameSessionToken(sessionToken, {
    expectedUserId: session.userId,
    expectedGame: "n_back",
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (!hasElapsedMinimumDuration(verifiedToken, getNBackMinimumDurationMs())) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "n_back",
    mode: String(payload.level),
    payload,
    score: 0,
    sessionToken: verifiedToken,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
