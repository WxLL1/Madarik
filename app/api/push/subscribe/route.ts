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
import { getServerEnv } from "@/lib/env.server";
import {
  pushPreferencesResponseSchema,
  subscribePushRequestSchema,
} from "@/lib/push/push-schemas";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const subscribePushLimiter = new DistributedRateLimiter("push_subscribe", 15, 60_000);

/**
 * POST /api/push/subscribe — saves or refreshes a browser Web Push
 * subscription for the signed-in user (capped at 5 devices server-side).
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/push/subscribe");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await subscribePushLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const env = getServerEnv();
  if (!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return createGameErrorResponse("PUSH_UNCONFIGURED");
  }

  const body = await parseGameBody(subscribePushRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("upsert_push_subscription", {
    p_user_id: session.userId,
    p_endpoint: body.data.endpoint,
    p_p256dh: body.data.keys.p256dh,
    p_auth: body.data.keys.auth,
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
