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
  joinLeagueRequestSchema,
  joinLeagueResponseSchema,
} from "@/lib/leagues/leagues";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const joinLeagueLimiter = new DistributedRateLimiter("leagues_join", 20, 60_000);

/**
 * POST /api/leagues/join — joins a private league by invite code, enforcing the
 * 30-member league cap atomically under a FOR UPDATE lock.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/leagues/join");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await joinLeagueLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(joinLeagueRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("join_private_league", {
    p_user_id: session.userId,
    p_invite_code: body.data.inviteCode,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = joinLeagueResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
