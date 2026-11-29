import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { dailyDraftResponseSchema } from "@/lib/api/daily-state";
import { dailyDraftSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

// Process-local fixed-window limiter (the blitz routes' pattern): at most a
// handful of drafts per real game, so 20/min is generous headroom.
const draftRateLimiter = new FixedWindowRateLimiter(20, 60_000);

/**
 * POST /api/games/daily/draft (PRD §5.1): upserts the signed-in user's
 * in-progress attempt so a reload restores it from the database, without
 * localStorage. One attempt per day is enforced server-side: once today's
 * result exists, the day's draft is closed for writing.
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
  const client = createSupabaseServiceRoleClient();

  const { data: existing, error: existsError } = await client
    .from("game_results")
    .select("id")
    .eq("user_id", session.userId)
    .eq("game", "daily_connections")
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
