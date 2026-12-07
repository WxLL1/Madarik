import { dailyDraftResponseSchema } from "@/lib/api/daily-state";
import { dailyDraftRequestSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import {
  getDailyStagesMinimumDurationMs,
  hasElapsedMinimumDuration,
  verifyGameSessionToken,
} from "@/lib/api/game-session-token";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { isValidDailyBundleDraft } from "@/lib/game/daily-bundle";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const draftRateLimiter = new DistributedRateLimiter("daily_draft", 20, 60_000);

/**
 * POST /api/games/daily/draft: upserts the signed-in user's stage-by-stage
 * in-progress attempt so a reload restores it from the database, without
 * localStorage.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/games/daily/draft");
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await draftRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(dailyDraftRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const today = getRiyadhToday(new Date());
  const { session_token: sessionToken, ...draftPayload } = body.data;
  const verifiedToken = verifyGameSessionToken(sessionToken, {
    expectedUserId: session.userId,
    expectedGame: "daily_puzzle",
    expectedDay: today,
  });
  if (verifiedToken === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  if (!isValidDailyBundleDraft(draftPayload, today)) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const minimumMs = getDailyStagesMinimumDurationMs(
    today,
    verifiedToken.draftCount ?? 0,
    draftPayload.completedStages.length,
  );
  if (!hasElapsedMinimumDuration(verifiedToken, minimumMs)) {
    return createGameErrorResponse("INVALID_RESULT");
  }

  const client = createSupabaseServiceRoleClient();

  const { data: existing, error: existsError } = await client
    .from("game_results")
    .select("id")
    .eq("user_id", session.userId)
    .eq("game", "daily_puzzle")
    .eq("platform_day", today)
    .maybeSingle();

  if (existsError) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }
  if (existing !== null) {
    return createGameErrorResponse("DAILY_RESULT_EXISTS");
  }

  const { error } = await client.from("daily_drafts").upsert(
    {
      user_id: session.userId,
      platform_day: today,
      draft: draftPayload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(dailyDraftResponseSchema.parse({ saved: true }));
}
