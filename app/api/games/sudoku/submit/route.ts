import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import { sudokuSubmitSchema } from "@/lib/api/game-payloads";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import {
  verifySudokuChallengeSolution,
  verifySudokuChallengeToken,
} from "@/lib/api/sudoku-challenge-token";

const sudokuSubmitRateLimiter = new DistributedRateLimiter("sudoku_submit", 20, 60_000);

/**
 * POST /api/games/sudoku/submit — verifies the signed challenge_token
 * (signature, 24-hour validity, and bound userId), checks the submitted grid's
 * SHA-256 hash against the token's solutionHash, and records the solve
 * atomically via record_game_result with payload.challenge_nonce (PRD §5.12).
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await sudokuSubmitRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(sudokuSubmitSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const tokenPayload = verifySudokuChallengeToken(body.data.challenge_token, {
    expectedUserId: session.userId,
  });
  if (tokenPayload === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (!verifySudokuChallengeSolution(tokenPayload, body.data.solution)) {
    return createGameErrorResponse("SOLUTION_MISMATCH");
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "sudoku",
    mode: String(tokenPayload.size),
    payload: { challenge_nonce: tokenPayload.nonce },
    score: 0,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
