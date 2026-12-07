import { wordConnectionsFinishRequestSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResultWithSessionToken,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  getWordConnectionsMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";

const wordConnectionsFinishRateLimiter = new DistributedRateLimiter(
  "word_connections_finish",
  10,
  60_000,
);

/**
 * POST /api/games/word-connections/finish: records one standalone Word
 * Connections win or loss for signed-in users against an approved bank puzzle.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/word-connections/finish");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await wordConnectionsFinishRateLimiter.consume(
    `user:${session.userId}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(wordConnectionsFinishRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { session_token: sessionToken, ...payload } = body.data;
  const verifiedToken = verifyGameSessionToken(sessionToken, {
    expectedUserId: session.userId,
    expectedGame: "word_connections",
    expectedPuzzleId: payload.puzzle_id,
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (
    !hasElapsedMinimumDuration(verifiedToken, getWordConnectionsMinimumDurationMs())
  ) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "word_connections",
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
