import { connection } from "next/server";
import { z } from "zod";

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
import { unsubscribePushRequestSchema } from "@/lib/push/push-schemas";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const unsubscribePushLimiter = new DistributedRateLimiter(
  "push_unsubscribe",
  20,
  60_000,
);

const deleteResponseSchema = z.strictObject({
  removedCount: z.number().int().min(0),
  remainingCount: z.number().int().min(0),
});

/**
 * POST /api/push/unsubscribe — removes the active endpoint (or all devices)
 * for the signed-in user.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/push/unsubscribe");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await unsubscribePushLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(unsubscribePushRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("delete_push_subscription", {
    p_user_id: session.userId,
    ...(body.data.endpoint !== undefined ? { p_endpoint: body.data.endpoint } : {}),
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = deleteResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
