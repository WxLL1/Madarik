import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResultWithSessionToken,
  withGameRoute,
} from "@/lib/api/game-service";
import { matrixFinishRequestSchema } from "@/lib/api/game-payloads";
import {
  getMatrixMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";

const matrixFinishRateLimiter = new DistributedRateLimiter("matrix_finish", 12, 60_000);

export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/matrix/finish");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await matrixFinishRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(matrixFinishRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { session_token: sessionToken, ...payload } = body.data;
  const verifiedToken = verifyGameSessionToken(sessionToken, {
    expectedUserId: session.userId,
    expectedGame: "matrix",
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (
    !hasElapsedMinimumDuration(
      verifiedToken,
      getMatrixMinimumDurationMs(payload.best_level),
    )
  ) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "matrix",
    mode: null,
    payload,
    score: 0,
    sessionToken: verifiedToken,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
