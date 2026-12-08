import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  guestProofSubmissionSchema,
  prepareGuestClaimResponseSchema,
} from "@/lib/api/guest-claim-schemas";
import {
  createGuestClaimToken,
  GUEST_CLAIM_TTL_MS,
  GUEST_START_TTL_MS,
} from "@/lib/api/guest-claim-token";
import { verifyGuestProofSubmission } from "@/lib/api/guest-claim-verifier";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const prepareClaimRateLimiter = new DistributedRateLimiter(
  "guest_prepare_claim",
  30,
  60_000,
);

/**
 * POST /api/games/guest/prepare-claim — validates a guest's finished run or
 * solution server-side and returns an opaque 15-minute HMAC `claim_token`
 * carrying the origin nonce so the browser never stores raw answers in
 * sessionStorage across OAuth redirects.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/guest/prepare-claim");
}

async function handlePOST(request: Request): Promise<Response> {
  const rateLimit = await prepareClaimRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(guestProofSubmissionSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const nowMs = Date.now();
  const client = createSupabaseServiceRoleClient();
  const verification = await verifyGuestProofSubmission({
    client,
    submission: body.data,
    nowMs,
    startMaxAgeMs: GUEST_START_TTL_MS,
    proofMaxAgeMs: GUEST_START_TTL_MS,
  });

  if (!verification.ok) {
    return createGameErrorResponse(verification.errorCode);
  }

  const { spec } = verification;
  const claimToken = createGuestClaimToken({
    nonce: spec.nonce,
    game: spec.game,
    mode: spec.mode,
    score: spec.score,
    payload: spec.payload,
    ...(spec.platformDay !== undefined ? { platformDay: spec.platformDay } : {}),
    ...(spec.blitzRun !== undefined ? { blitzRun: spec.blitzRun } : {}),
    nowMs,
  });

  return createGameSuccessResponse(
    prepareGuestClaimResponseSchema.parse({
      claim_token: claimToken,
      game: spec.game,
      expires_at_ms: nowMs + GUEST_CLAIM_TTL_MS,
    }),
  );
}
