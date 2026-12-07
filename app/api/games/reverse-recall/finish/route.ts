import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResultWithSessionToken,
  withGameRoute,
} from "@/lib/api/game-service";
import { reverseRecallFinishRequestSchema } from "@/lib/api/game-payloads";
import {
  getReverseRecallMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";

const reverseRecallFinishRateLimiter = new DistributedRateLimiter(
  "reverse_recall_finish",
  10,
  60_000,
);

export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/reverse-recall/finish");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await reverseRecallFinishRateLimiter.consume(
    `user:${session.userId}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(reverseRecallFinishRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { session_token: sessionToken, ...payload } = body.data;
  const verifiedToken = verifyGameSessionToken(sessionToken, {
    expectedUserId: session.userId,
    expectedGame: "reverse_recall",
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (
    !hasElapsedMinimumDuration(
      verifiedToken,
      getReverseRecallMinimumDurationMs(payload.levels_completed),
    )
  ) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "reverse_recall",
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
