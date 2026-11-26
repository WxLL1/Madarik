import { connection } from "next/server";
import { z } from "zod";

import { createDailyErrorResponse, createDailySuccessResponse } from "@/lib/api/daily";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { dailyPayloadSchema } from "@/lib/game/schemas";
import { createSupabaseReadClient } from "@/lib/supabase.server";

const dailyPuzzleRowSchema = z.strictObject({
  payload: z.unknown(),
  publish_date: z.iso.date(),
});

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

  const { data, error } = await createSupabaseReadClient()
    .from("puzzles")
    .select("payload, publish_date")
    .eq("type", "word_connections")
    .eq("status", "approved")
    .eq("publish_date", puzzleDate)
    .maybeSingle();

  if (error) {
    return createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
  }

  if (data === null) {
    return createDailyErrorResponse("DAILY_PUZZLE_NOT_FOUND");
  }

  const row = dailyPuzzleRowSchema.safeParse(data);
  if (!row.success || row.data.publish_date !== puzzleDate) {
    return createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
  }

  const dailyPayload = dailyPayloadSchema.safeParse({
    number,
    payload: row.data.payload,
  });

  if (!dailyPayload.success) {
    return createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
  }

  const responseTime = new Date();

  if (getRiyadhToday(responseTime) !== puzzleDate) {
    return allowRolloverRetry
      ? resolveDailyResponse(false)
      : createDailyErrorResponse("DAILY_PUZZLE_UNAVAILABLE");
  }

  return createDailySuccessResponse(dailyPayload.data, responseTime);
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
