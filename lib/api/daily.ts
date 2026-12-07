import { z } from "zod";

import { getNextRiyadhMidnight } from "@/lib/game/riyadh-date";
import type { DailyBundlePayload } from "@/lib/game/daily-bundle";

export const dailyErrorCodeSchema = z.enum([
  "DAILY_PUZZLE_NOT_FOUND",
  "DAILY_PUZZLE_UNAVAILABLE",
  "RATE_LIMITED",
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
  RATE_LIMITED: {
    status: 429,
    message: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  },
  INTERNAL_ERROR: {
    status: 500,
    message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
  },
} as const satisfies Record<DailyErrorCode, { status: number; message: string }>;

const noStoreHeaders = {
  "Cache-Control": "no-store",
} as const;

export function createDailyErrorResponse(
  code: DailyErrorCode,
  additionalHeaders?: HeadersInit,
): Response {
  const definition = errorDefinitions[code];
  const body: DailyErrorResponse = {
    error: { code, message: definition.message },
  };

  const headers = new Headers(additionalHeaders);
  headers.set("Cache-Control", noStoreHeaders["Cache-Control"]);
  if (code === "RATE_LIMITED" && !headers.has("Retry-After")) {
    headers.set("Retry-After", "60");
  }

  return Response.json(body, {
    status: definition.status,
    headers,
  });
}

export function createDailyRateLimitResponse(retryAfterSeconds: number): Response {
  return createDailyErrorResponse("RATE_LIMITED", {
    "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))),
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
