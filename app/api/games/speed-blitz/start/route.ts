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
import { sanitizeBlitzQuestionPayload } from "@/lib/api/speed-blitz";
import {
  BLITZ_BUCKET_SIZES,
  type DrawnBlitzQuestion,
} from "@/lib/api/speed-blitz-bank";
import { getRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import {
  BLITZ_MAX_RUNS_PER_DAY,
  resolveBlitzWeekStart,
} from "@/lib/progression/speed-blitz";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const START_RATE_LIMIT_MAX = 6;
const START_RATE_LIMIT_WINDOW_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

const startRateLimiter = new DistributedRateLimiter(
  "blitz_start",
  START_RATE_LIMIT_MAX,
  START_RATE_LIMIT_WINDOW_MS,
);

const blitzQuestionRowSchema = z.strictObject({
  id: z.number().int().positive(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  payload: z.unknown(),
});

const startBlitzRunRpcSchema = z.strictObject({
  run_id: z.string().uuid(),
  questions: z.array(blitzQuestionRowSchema),
});

/**
 * POST /api/games/speed-blitz/start (PRD §5.16, §8): verifies session,
 * enforces the 12-runs-per-day cap, draws up to 160 approved tier-bucketed
 * questions without answers, and opens the `blitz_runs` row in a single RPC.
 */
export async function POST(request: Request): Promise<Response> {
  void request;
  return withGameRoute(() => handlePOST());
}

async function handlePOST(): Promise<Response> {
  await connection();

  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = await startRateLimiter.consume(`user:${session.userId}`);
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const client = createSupabaseServiceRoleClient();
  const today = getRiyadhToday(new Date());
  const dayStartUtc = getRiyadhMidnight(today);
  const dayEndUtc = new Date(dayStartUtc.getTime() + DAY_MS);

  const { data, error } = await client.rpc("start_blitz_run", {
    p_user_id: session.userId,
    p_week_start: resolveBlitzWeekStart(today),
    p_day_start_utc: dayStartUtc.toISOString(),
    p_day_end_utc: dayEndUtc.toISOString(),
    p_max_runs: BLITZ_MAX_RUNS_PER_DAY,
    p_t1: BLITZ_BUCKET_SIZES[1],
    p_t2: BLITZ_BUCKET_SIZES[2],
    p_t3: BLITZ_BUCKET_SIZES[3],
  });

  if (error) {
    return mapRpcErrorResponse(error);
  }

  const parsed = startBlitzRunRpcSchema.safeParse(data);
  if (!parsed.success) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  const byTier: Record<1 | 2 | 3, DrawnBlitzQuestion[]> = {
    1: [],
    2: [],
    3: [],
  };
  for (const row of parsed.data.questions) {
    if (byTier[row.tier].length < BLITZ_BUCKET_SIZES[row.tier]) {
      byTier[row.tier].push({
        id: row.id,
        tier: row.tier,
        payload: sanitizeBlitzQuestionPayload(row.payload),
      });
    }
  }

  if (byTier[1].length === 0 || byTier[2].length === 0 || byTier[3].length === 0) {
    return createGameErrorResponse("PUZZLE_UNAVAILABLE");
  }

  return createGameSuccessResponse({
    run_id: parsed.data.run_id,
    questions: [...byTier[1], ...byTier[2], ...byTier[3]],
  });
}
