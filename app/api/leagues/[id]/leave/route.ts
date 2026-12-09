import { connection } from "next/server";
import { z } from "zod";

import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  mapRpcErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import { leaveLeagueResponseSchema } from "@/lib/leagues/leagues";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const leagueIdSchema = z.uuid();
const leaveLeagueLimiter = new DistributedRateLimiter("leagues_leave", 20, 60_000);

/**
 * POST /api/leagues/[id]/leave — removes the signed-in caller from a private
 * league and promotes the earliest remaining member (or deletes empty clubs).
 */
export async function POST(
  _request: Request,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<Response> {
  return withGameRoute(() => handlePOST(context), "/api/leagues/[id]/leave");
}

async function handlePOST(context: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await leaveLeagueLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const { id } = await context.params;
  const parsedId = leagueIdSchema.safeParse(id);
  if (!parsedId.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("leave_private_league", {
    p_user_id: session.userId,
    p_league_id: parsedId.data,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = leaveLeagueResponseSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
