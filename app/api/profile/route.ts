import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  isGameRouteFailure,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { meProfileRowSchema } from "@/lib/api/me";
import { safeRevalidateLeaderboard } from "@/lib/api/public-cache";
import { profileUpdateSchema } from "@/lib/auth-forms";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const profileRateLimiter = new DistributedRateLimiter("profile", 15, 60_000);

/**
 * POST /api/profile (PRD §5.6): saves the signed-in user's chosen MSA display
 * name (and optional Zod-validated IANA timezone) to `public.profiles`.
 * Session-guarded; guests receive 401.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession({ disableCookieCache: true });
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await profileRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(profileUpdateSchema, request);
  if (isGameRouteFailure(body)) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const payload = {
    id: session.userId,
    display_name: body.data.displayName,
    updated_at: new Date().toISOString(),
    ...(body.data.timezone !== undefined ? { timezone: body.data.timezone } : {}),
  };

  const { data, error } = await client
    .from("profiles")
    .upsert(payload, { onConflict: "id" })
    .select("display_name, timezone")
    .single();

  if (error || data === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const parsed = meProfileRowSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  safeRevalidateLeaderboard();

  return createGameSuccessResponse({
    profile: {
      displayName: parsed.data.display_name,
      timezone: parsed.data.timezone,
    },
  });
}
