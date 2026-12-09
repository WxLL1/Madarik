import { connection } from "next/server";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  mapRpcErrorResponse,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import {
  pushPreferencesResponseSchema,
  updatePushPreferencesRequestSchema,
} from "@/lib/push/push-schemas";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const pushReadLimiter = new DistributedRateLimiter("push_read", 60, 60_000);
const pushUpdateLimiter = new DistributedRateLimiter("push_update", 20, 60_000);

/**
 * GET /api/push/preferences — returns the signed-in user's Web Push status,
 * preferred hour, timezone, enabled toggles, and current streak.
 */
export async function GET(): Promise<Response> {
  return withGameRoute(() => handleGET(), "/api/push/preferences");
}

async function handleGET(): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await pushReadLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("get_push_preferences", {
    p_user_id: session.userId,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = pushPreferencesResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}

/**
 * PATCH /api/push/preferences — updates reminder hour, timezone, and flags
 * across all active Web Push subscriptions belonging to the user.
 */
export async function PATCH(request: Request): Promise<Response> {
  return withGameRoute(() => handlePATCH(request), "/api/push/preferences");
}

async function handlePATCH(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await pushUpdateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(updatePushPreferencesRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("update_push_preferences", {
    p_user_id: session.userId,
    p_preferred_hour: body.data.preferredHour,
    p_timezone: body.data.timezone,
    p_daily_enabled: body.data.dailyReminderEnabled,
    p_friday_enabled: body.data.fridayBlitzEnabled,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = pushPreferencesResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
