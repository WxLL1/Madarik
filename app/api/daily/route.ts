import { connection } from "next/server";

import {
  createDailyErrorResponse,
  createDailyRateLimitResponse,
  createDailySuccessResponse,
} from "@/lib/api/daily";
import { buildDailyBundle } from "@/lib/api/daily-server";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { logServerError, logServerWarn } from "@/lib/api/server-log";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseReadClient } from "@/lib/supabase.server";

const dailyRateLimiter = new DistributedRateLimiter("daily", 60, 60_000);

async function resolveDailyResponse(allowRolloverRetry: boolean): Promise<Response> {
  const requestTime = new Date();
  const puzzleDate = getRiyadhToday(requestTime);
  const { MADARIK_LAUNCH_DATE } = getServerEnv();

  let number: number;
  try {
    number = getPuzzleNumber(MADARIK_LAUNCH_DATE, puzzleDate);
  } catch (error) {
    if (error instanceof RangeError) {
      return createDailyErrorResponse("DAILY_PUZZLE_NOT_FOUND");
    }
    throw error;
  }

  let bundle;
  try {
    bundle = await getCachedDailyBundle(puzzleDate, number);
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("DAILY_PUZZLE_NOT_FOUND")) {
        return createDailyErrorResponse("DAILY_PUZZLE_NOT_FOUND");
      }
      if (message.includes("DAILY_PUZZLE_UNAVAILABLE")) {
        return createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
      }
      throw error;
    }

    logServerWarn(
      {
        event: "daily_bundle_cache_fallback",
        route: "/api/daily",
        details: { puzzleDate },
      },
      error,
    );
    const built = await buildDailyBundle({
      client: createSupabaseReadClient(),
      puzzleDate,
      number,
    });
    if (!built.ok) {
      return createDailyErrorResponse(built.code);
    }
    bundle = built.bundle;
  }

  const responseTime = new Date();

  if (getRiyadhToday(responseTime) !== puzzleDate) {
    return allowRolloverRetry
      ? resolveDailyResponse(false)
      : createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
  }

  return createDailySuccessResponse(bundle, responseTime);
}

export async function GET(request?: Request): Promise<Response> {
  // Cache Components must not capture the current date or database result at build.
  await connection();

  const rateLimit = await dailyRateLimiter.consume(
    `ip:${getRateLimitKey(request?.headers ?? new Headers())}`,
  );
  if (!rateLimit.allowed) {
    return createDailyRateLimitResponse(rateLimit.retryAfterSeconds);
  }

  try {
    return await resolveDailyResponse(true);
  } catch (error) {
    logServerError(
      {
        event: "daily_route_unhandled_error",
        route: "/api/daily",
        code: "INTERNAL_ERROR",
      },
      error,
    );
    return createDailyErrorResponse("INTERNAL_ERROR");
  }
}
