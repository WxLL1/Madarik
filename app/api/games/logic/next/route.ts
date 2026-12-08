import { connection } from "next/server";
import { z } from "zod";

import { logicSizeSchema } from "@/lib/api/game-payloads";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  withGameRoute,
} from "@/lib/api/game-service";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  fetchCachedLogicNextForUser,
  fetchLogicNextForUser,
} from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export const LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS = 30;
const GUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const guestNextRateLimiter = new DistributedRateLimiter(
  "logic_next_guest",
  LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS,
  GUEST_RATE_LIMIT_WINDOW_MS,
);
const userNextRateLimiter = new DistributedRateLimiter(
  "logic_next_user",
  60,
  GUEST_RATE_LIMIT_WINDOW_MS,
);

const requestedIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0);

/**
 * GET /api/games/logic/next?size=3|4&id=N — serves an approved logic puzzle
 * without its solution (PRD §5.13) plus the approved catalog for the puzzle
 * picker. Signed-in players prefer unsolved puzzles and see solved indicators;
 * guests play instantly under an IP rate limit (PRD §5.6).
 */
export async function GET(request: Request): Promise<Response> {
  return withGameRoute(() => handleGET(request));
}

async function handleGET(request: Request): Promise<Response> {
  await connection();

  const searchParams = new URL(request.url).searchParams;

  const sizeParam = searchParams.get("size");
  const parsedSize = sizeParam === null ? null : logicSizeSchema.safeParse(sizeParam);
  if (parsedSize !== null && !parsedSize.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }
  const requestedSize = parsedSize === null ? null : Number(parsedSize.data);

  const idParam = searchParams.get("id");
  const parsedId = idParam === null ? null : requestedIdSchema.safeParse(idParam);
  if (parsedId !== null && !parsedId.success) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }
  const requestedId = parsedId === null ? null : parsedId.data;

  const session = await getSession();
  const userId = session?.user?.id ?? null;

  const rateLimit = userId
    ? await userNextRateLimiter.consume(`user:${userId}`)
    : await guestNextRateLimiter.consume(`ip:${getRateLimitKey(request.headers)}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();

  let result;
  try {
    result = await fetchCachedLogicNextForUser({
      client,
      userId,
      requestedSize,
      requestedId,
    });
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      throw error;
    }
    result = await fetchLogicNextForUser({
      client,
      userId,
      requestedSize,
      requestedId,
    });
  }

  if (!result.ok) {
    return createGameErrorResponse(result.code);
  }

  return createGameSuccessResponse(result.data);
}
