import { connection } from "next/server";

import { createDailyErrorResponse, createDailySuccessResponse } from "@/lib/api/daily";
import { buildDailyBundle } from "@/lib/api/daily-server";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createSupabaseReadClient } from "@/lib/supabase.server";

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
  } catch {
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

export async function GET(): Promise<Response> {
  // Cache Components must not capture the current date or database result at build.
  await connection();

  try {
    return await resolveDailyResponse(true);
  } catch {
    return createDailyErrorResponse("INTERNAL_ERROR");
  }
}
