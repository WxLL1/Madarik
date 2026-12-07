import { mapRpcErrorResponse } from "@/lib/api/game-errors";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  gameSession,
  parseGameBody,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter } from "@/lib/api/ip-rate-limit";
import {
  progressImportRequestSchema,
  progressImportSummarySchema,
} from "@/lib/api/import";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

// The import runs once per account; a small per-user limiter bounds retries.
const importRateLimiter = new DistributedRateLimiter("import", 3, 60_000);

/**
 * POST /api/import (PRD §5.6): the one-time offer to carry Phase 1 local data
 * — best streak, matrix best level/plays, finished daily records within 90
 * days — into a brand-new account. The route zod-validates the device
 * payload, and the atomic import_local_progress function re-verifies
 * eligibility, re-checks every date against the database's Riyadh clock, and
 * awards nothing (no XP, no milestones, no achievements at import time).
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await importRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const body = await parseGameBody(progressImportRequestSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "import_local_progress",
    {
      p_user: session.userId,
      p_payload: body.data,
    },
  );

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = progressImportSummarySchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse(parsed.data);
}
