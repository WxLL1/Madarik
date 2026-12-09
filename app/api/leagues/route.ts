import { randomBytes } from "node:crypto";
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
  createLeagueRequestSchema,
  leagueSummarySchema,
  listLeaguesResponseSchema,
} from "@/lib/leagues/leagues";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 8;
const MAX_CREATE_RETRIES = 4;

const leaguesReadLimiter = new DistributedRateLimiter("leagues_read", 60, 60_000);
const leaguesCreateLimiter = new DistributedRateLimiter("leagues_create", 10, 60_000);

function generateInviteCode(): string {
  const bytes = randomBytes(INVITE_CODE_LENGTH);
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += INVITE_CODE_ALPHABET[bytes[i]! % INVITE_CODE_ALPHABET.length];
  }
  return code;
}

/**
 * GET /api/leagues — lists the signed-in caller's private leagues/clubs.
 */
export async function GET(): Promise<Response> {
  return withGameRoute(() => handleGET(), "/api/leagues");
}

async function handleGET(): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await leaguesReadLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("get_user_leagues", {
    p_user_id: session.userId,
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = listLeaguesResponseSchema.safeParse({ leagues: data });
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}

/**
 * POST /api/leagues — creates a new private league (max 30 members) with a
 * unique invite code and enrolls the creator as owner.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request), "/api/leagues");
}

async function handlePOST(request: Request): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await leaguesCreateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(createLeagueRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const client = createSupabaseServiceRoleClient();
  for (let attempt = 0; attempt < MAX_CREATE_RETRIES; attempt += 1) {
    const inviteCode = generateInviteCode();
    const { data, error } = await client.rpc("create_private_league", {
      p_user_id: session.userId,
      p_name: body.data.name,
      p_invite_code: inviteCode,
    });

    if (error) {
      if (error.code === "23505" && attempt < MAX_CREATE_RETRIES - 1) {
        continue;
      }
      return mapRpcErrorResponse(error);
    }

    const parsed = leagueSummarySchema.safeParse(data);
    if (!parsed.success) {
      return createGameErrorResponse("INTERNAL_ERROR");
    }

    return createGameSuccessResponse(parsed.data);
  }

  return createGameErrorResponse("INTERNAL_ERROR");
}
