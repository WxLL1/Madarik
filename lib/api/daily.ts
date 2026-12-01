import { z } from "zod";

import { getNextRiyadhMidnight } from "@/lib/game/riyadh-date";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";

export const dailyErrorCodeSchema = z.enum([
  "DAILY_PUZZLE_NOT_FOUND",
  "DAILY_PUZZLE_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export const dailyErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: dailyErrorCodeSchema,
    message: z.string().min(1),
  }),
});

export type DailyErrorCode = z.infer<typeof dailyErrorCodeSchema>;
export type DailyErrorResponse = z.infer<typeof dailyErrorResponseSchema>;

const errorDefinitions = {
  DAILY_PUZZLE_NOT_FOUND: {
    status: 404,
    message: "لغز اليوم غير متاح.",
  },
  DAILY_PUZZLE_UNAVAILABLE: {
    status: 502,
    message: "تعذر تحميل لغز اليوم. حاول مرة أخرى لاحقًا.",
  },
  INTERNAL_ERROR: {
    status: 500,
    message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
  },
} as const satisfies Record<DailyErrorCode, { status: number; message: string }>;

const noStoreHeaders = {
  "Cache-Control": "no-store",
} as const;

export function createDailyErrorResponse(code: DailyErrorCode): Response {
  const definition = errorDefinitions[code];
  const body: DailyErrorResponse = {
    error: { code, message: definition.message },
  };

  return Response.json(body, {
    status: definition.status,
    headers: noStoreHeaders,
  });
}

export function getDailyCacheHeaders(now: Date): HeadersInit {
  const expires = getNextRiyadhMidnight(now);
  const maxAge = Math.max(0, Math.floor((expires.getTime() - now.getTime()) / 1000));

  return {
    "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}, must-revalidate`,
    Expires: expires.toUTCString(),
  };
}

export function createDailySuccessResponse(
  payload: DailyBundlePayload,
  now: Date,
): Response {
  return Response.json(payload, {
    headers: getDailyCacheHeaders(now),
  });
}
