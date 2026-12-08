import { claimSessionNonce, releaseSessionNonce } from "@/lib/api/game-session-token";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  claimGuestRunRequestSchema,
  claimGuestRunResponseSchema,
} from "@/lib/api/guest-claim-schemas";
import { GUEST_CLAIM_TTL_MS, verifyGuestClaimToken } from "@/lib/api/guest-claim-token";
import {
  verifyGuestProofSubmission,
  type VerifiedGuestClaimSpec,
} from "@/lib/api/guest-claim-verifier";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { logServerError } from "@/lib/api/server-log";
import {
  addCivilDays,
  getRiyadhMidnight,
  getRiyadhToday,
} from "@/lib/game/riyadh-date";
import {
  BLITZ_MAX_RUNS_PER_DAY,
  resolveBlitzWeekStart,
} from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const claimGuestRunRateLimiter = new DistributedRateLimiter(
  "claim_guest_run",
  20,
  60_000,
);

/**
 * POST /api/games/claim-guest-run — session-guarded endpoint converting a
 * guest's verified run proof (`claim_token`, Speed Blitz `guest_token`,
 * Sudoku `challenge_token + solution`, or signed `guest_start_token` bundle)
 * into real server-side XP, streak, leaderboard, and progression credits.
 * Enforces 15-minute expiry, cross-game rejection, and atomic replay locking.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/claim-guest-run");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await claimGuestRunRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(claimGuestRunRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const nowMs = Date.now();
  const today = getRiyadhToday(new Date(nowMs));
  const client = createSupabaseServiceRoleClient();
  let spec: VerifiedGuestClaimSpec;

  if ("claim_token" in body.data) {
    const verified = verifyGuestClaimToken(body.data.claim_token, {
      expectedGame: body.data.game,
      maxAgeMs: GUEST_CLAIM_TTL_MS,
      nowMs,
    });
    if (!verified.ok) {
      return createGameErrorResponse(
        verified.reason === "expired" ? "CLAIM_EXPIRED" : "INVALID_PAYLOAD",
      );
    }

    if (
      verified.payload.game === "daily_puzzle" &&
      verified.payload.platformDay !== today
    ) {
      return createGameErrorResponse("CLAIM_EXPIRED");
    }

    spec = {
      nonce: verified.payload.nonce,
      game: verified.payload.game,
      mode: verified.payload.mode,
      score: verified.payload.score,
      payload: verified.payload.payload,
      platformDay: verified.payload.platformDay,
      blitzRun: verified.payload.blitzRun,
    };
  } else {
    const verified = await verifyGuestProofSubmission({
      client,
      submission: body.data,
      nowMs,
      startMaxAgeMs: GUEST_CLAIM_TTL_MS,
      proofMaxAgeMs: GUEST_CLAIM_TTL_MS,
    });
    if (!verified.ok) {
      return createGameErrorResponse(verified.errorCode);
    }
    spec = verified.spec;
  }

  if (spec.game === "speed_blitz") {
    const dayStartIso = getRiyadhMidnight(today).toISOString();
    const dayEndIso = getRiyadhMidnight(addCivilDays(today, 1)).toISOString();
    const { count, error: countError } = await client
      .from("blitz_runs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.userId)
      .gte("started_at", dayStartIso)
      .lt("started_at", dayEndIso);

    if (countError) {
      logServerError(
        { event: "claim_guest_blitz_count_failed", details: { game: spec.game } },
        countError,
      );
      return createGameErrorResponse("INTERNAL_ERROR");
    }

    if ((count ?? 0) >= BLITZ_MAX_RUNS_PER_DAY) {
      return createGameErrorResponse("DAILY_RUN_LIMIT");
    }
  }

  const nonceIdentity = {
    nonce: spec.nonce,
    userId: session.userId,
    game: spec.game,
    issuedAtMs: nowMs,
    ttlMs: GUEST_CLAIM_TTL_MS,
  } as const;

  const claimStatus = await claimSessionNonce({
    client,
    token: nonceIdentity,
    nowMs,
  });

  if (claimStatus === "replayed") {
    return createGameErrorResponse("CLAIM_ALREADY_USED");
  }
  if (claimStatus === "error") {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: spec.game,
    mode: spec.mode,
    payload: spec.payload,
    score: spec.score,
  });

  if (!result.ok) {
    if (result.response.status >= 500) {
      await releaseSessionNonce({ client, token: nonceIdentity });
    }
    return result.response;
  }

  if (spec.game === "speed_blitz" && spec.blitzRun !== undefined) {
    const { error: blitzInsertError } = await client.from("blitz_runs").insert({
      user_id: session.userId,
      week_start: resolveBlitzWeekStart(today),
      question_ids: spec.blitzRun.issuedIds,
      answered_ids: spec.blitzRun.answeredIds,
      started_at: new Date(spec.blitzRun.startedAtMs).toISOString(),
      closed_at: new Date(nowMs).toISOString(),
      status: "closed",
      score: spec.score,
      max_combo: spec.blitzRun.maxCombo,
      correct: spec.blitzRun.correct,
      wrong: spec.blitzRun.wrong,
      combo: 0,
    });

    if (blitzInsertError) {
      logServerError(
        {
          event: "claim_guest_blitz_insert_failed",
          details: { game: spec.game },
        },
        blitzInsertError,
      );
    }
  }

  return createGameSuccessResponse(
    claimGuestRunResponseSchema.parse({
      claimed: true,
      game: spec.game,
      summary: result.data,
    }),
  );
}
