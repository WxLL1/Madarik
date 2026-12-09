import { connection } from "next/server";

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
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { rootsSubmitRequestSchema } from "@/lib/api/roots";
import { verifyRootsSubmission } from "@/lib/game/roots";

const rootsSubmitLimiter = new DistributedRateLimiter("roots_submit", 15, 60_000);

/**
 * POST /api/games/roots/submit — validates the HMAC-signed session token,
 * replays every picked word per stage against the authoritative curated root
 * bank (`verifyRootsSubmission`), enforces timing & single-use nonce bounds,
 * and records the run atomically via `record_game_result`.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/roots/submit");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await rootsSubmitLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(rootsSubmitRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const verifiedToken = verifyGameSessionToken(body.data.session_token, {
    expectedUserId: session.userId,
    expectedGame: "roots",
  });
  if (verifiedToken === null || verifiedToken.rootIds === undefined) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const evaluated = verifyRootsSubmission({
    expectedPuzzleIds: verifiedToken.rootIds,
    stages: body.data.stages,
  });
  if (evaluated === null) {
    return createGameErrorResponse("SOLUTION_MISMATCH");
  }

  const minimumMs = evaluated.outcome === "win" ? 4_500 : 1_500;
  if (!hasElapsedMinimumDuration(verifiedToken, minimumMs)) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const result = await recordGameResultWithSessionToken({
    userId: session.userId,
    game: "roots",
    mode: null,
    payload: {
      outcome: evaluated.outcome,
      stages_passed: evaluated.stagesPassed,
      correct_derivations: evaluated.correctDerivations,
      mistakes: evaluated.mistakes,
      puzzle_ids: evaluated.puzzleIds,
      ...(body.data.elapsed_ms !== undefined
        ? { elapsed_ms: body.data.elapsed_ms }
        : {}),
    },
    score: evaluated.correctDerivations,
    sessionToken: verifiedToken,
  });

  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
