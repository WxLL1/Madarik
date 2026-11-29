import { z } from "zod";

import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  gameSession,
  withGameRoute,
} from "@/lib/api/game-service";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";
import {
  BLITZ_MAX_RUNS_PER_DAY,
  resolveBlitzWeekStart,
} from "@/lib/progression/speed-blitz";
import { getRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { shuffle } from "@/lib/game/shuffle";

const DAY_MS = 24 * 60 * 60 * 1_000;

// Process-local fixed-window limiters (the /api/events pattern): they bound
// the high-frequency blitz surface per client; the run cap itself is enforced
// against the database below.
const startRateLimiter = new FixedWindowRateLimiter(6, 60_000);

/** Draw sizes per tier: enough for the worst-case 90 s answer rate. */
const bucketSizes = { 1: 60, 2: 40, 3: 40 } as const;

const questionRowSchema = z.strictObject({
  id: z.number().int().positive(),
  tier: z.number().int().min(1).max(3),
  payload: z.unknown(),
});

/**
 * POST /api/games/speed-blitz/start — creates the server-side run row and
 * issues the questions per tier bucket WITHOUT their answers (PRD §5.16):
 * the client presents the next question from the bucket matching its live
 * combo; the server enforces the tier ladder at answer time. Maximum 12 runs
 * per user per Riyadh day, server-enforced.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const rateLimit = startRateLimiter.consume(getRateLimitKey(request.headers));
  if (!rateLimit.allowed) {
    return createGameErrorResponse("RATE_LIMITED");
  }

  const client = createSupabaseServiceRoleClient();
  const today = getRiyadhToday(new Date());

  // The 12-runs-per-day cap counts the runs started on the current platform
  // day: started_at within [Riyadh midnight, next Riyadh midnight) in UTC.
  const dayStartUtc = getRiyadhMidnight(today);
  const dayEndUtc = new Date(dayStartUtc.getTime() + DAY_MS);

  const { count, error: countError } = await client
    .from("blitz_runs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", session.userId)
    .gte("started_at", dayStartUtc.toISOString())
    .lt("started_at", dayEndUtc.toISOString());

  if (countError) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  if ((count ?? 0) >= BLITZ_MAX_RUNS_PER_DAY) {
    return createGameErrorResponse("DAILY_RUN_LIMIT");
  }

  // Per-tier buckets, drawn from the approved bank and shuffled so no client
  // can predict or reuse an order across runs. A run needs every tier: the
  // combo ladder would otherwise strand the player at a missing bucket.
  const questions: z.infer<typeof questionRowSchema>[] = [];
  for (const tier of [1, 2, 3] as const) {
    const { data, error } = await client
      .from("blitz_questions")
      .select("id, tier, payload")
      .eq("status", "approved")
      .eq("tier", tier);

    if (error) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    const rows = (data ?? []).flatMap((row) => {
      const parsed = questionRowSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    });

    if (rows.length === 0) {
      return createGameErrorResponse("PUZZLE_UNAVAILABLE");
    }

    questions.push(...shuffle(rows).slice(0, bucketSizes[tier]));
  }

  const { data: run, error: insertError } = await client
    .from("blitz_runs")
    .insert({
      user_id: session.userId,
      week_start: resolveBlitzWeekStart(today),
      question_ids: questions.map((question) => question.id),
    })
    .select("id")
    .single();

  if (insertError || run === null) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  const runId = z.string().uuid().safeParse(run.id);
  if (!runId.success) {
    return createGameErrorResponse("INTERNAL_ERROR");
  }

  return createGameSuccessResponse({
    run_id: runId.data,
    questions: questions.map((question) => ({
      id: question.id,
      tier: question.tier,
      payload: question.payload,
    })),
  });
}
