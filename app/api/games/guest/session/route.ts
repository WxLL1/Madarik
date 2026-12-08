import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  guestSessionStartResponseSchema,
  guestSessionStartSchema,
} from "@/lib/api/guest-claim-schemas";
import { createGuestStartToken } from "@/lib/api/guest-claim-token";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getRiyadhToday } from "@/lib/game/riyadh-date";

const guestSessionRateLimiter = new DistributedRateLimiter(
  "guest_session_start",
  60,
  60_000,
);

/**
 * POST /api/games/guest/session — mints an HMAC-signed `guest_start_token`
 * for guests starting un-tokenized games so a finished guest run can later be
 * verified and claimed after OAuth sign-in, with zero DB queries or writes.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/guest/session");
}

async function handlePOST(request: Request): Promise<Response> {
  const rateLimit = await guestSessionRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(guestSessionStartSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { game, puzzle_id: puzzleId, logic_puzzle_id: logicPuzzleId } = body.data;
  if (game === "word_connections" && puzzleId === undefined) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }
  if (game === "logic_grid" && logicPuzzleId === undefined) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const guestStartToken = createGuestStartToken({
    game,
    ...(game === "word_connections" ? { puzzleId } : {}),
    ...(game === "logic_grid" ? { logicPuzzleId } : {}),
    ...(game === "daily_puzzle" ? { day: getRiyadhToday(new Date()) } : {}),
  });

  return createGameSuccessResponse(
    guestSessionStartResponseSchema.parse({ guest_start_token: guestStartToken }),
  );
}
