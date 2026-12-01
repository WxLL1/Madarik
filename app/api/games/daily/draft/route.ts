import { dailyDraftResponseSchema } from "@/lib/api/daily-state";
import { dailyDraftSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { isValidDailyBundleDraft } from "@/lib/game/daily-bundle";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const draftRateLimiter = new FixedWindowRateLimiter(20, 60_000);

/**
 * POST /api/games/daily/draft: upserts the signed-in user's stage-by-stage
 * in-progress attempt so a reload restores it from the database, without
 * localStorage.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = draftRateLimiter.consume(getRateLimitKey(request.headers));
  if (!rateLimit.allowed) {
    return createGameErrorResponse("RATE_LIMITED");
  }

  const body = await parseGameBody(dailyDraftSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const today = getRiyadhToday(new Date());
  if (!isValidDailyBundleDraft(body.data, today)) {
    return createGameErrorResponse("INVALID_PAYLOAD");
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
      draft: body.data,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (error) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(dailyDraftResponseSchema.parse({ saved: true }));
}
