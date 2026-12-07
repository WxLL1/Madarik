import { z } from "zod";

import type { AnalyticsEvent } from "@/lib/api/event-schemas";
import type { Database } from "@/lib/supabase/database.types";

export const EVENT_RATE_LIMIT_MAX_REQUESTS = 30;
export const EVENT_RATE_LIMIT_WINDOW_MS = 60_000;

export type EventInsert = Database["public"]["Tables"]["events"]["Insert"];

export function toEventInsert(event: AnalyticsEvent): EventInsert {
  return {
    anon_id: event.anonId,
    event: event.event,
    props: event.props,
    puzzle_date: "puzzleDate" in event ? event.puzzleDate : null,
  };
}

export const eventErrorCodeSchema = z.enum([
  "INVALID_EVENT",
  "RATE_LIMITED",
  "EVENT_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export const eventErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: eventErrorCodeSchema,
    message: z.string().min(1),
  }),
});

export type EventErrorCode = z.infer<typeof eventErrorCodeSchema>;
export type EventErrorResponse = z.infer<typeof eventErrorResponseSchema>;

const errorDefinitions = {
  INVALID_EVENT: {
    status: 400,
    message: "بيانات الحدث غير صالحة.",
  },
  RATE_LIMITED: {
    status: 429,
    message: "عدد الطلبات كبير. حاول مرة أخرى لاحقًا.",
  },
  EVENT_UNAVAILABLE: {
    status: 502,
    message: "تعذر تسجيل الحدث. حاول مرة أخرى لاحقًا.",
  },
  INTERNAL_ERROR: {
    status: 500,
    message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
  },
} as const satisfies Record<EventErrorCode, { status: number; message: string }>;

const noStoreHeaders = {
  "Cache-Control": "no-store",
} as const;

export function createEventErrorResponse(
  code: EventErrorCode,
  additionalHeaders?: HeadersInit,
): Response {
  const definition = errorDefinitions[code];
  const headers = new Headers(additionalHeaders);
  headers.set("Cache-Control", noStoreHeaders["Cache-Control"]);
  if (code === "RATE_LIMITED" && !headers.has("Retry-After")) {
    headers.set("Retry-After", "60");
  }

  const body: EventErrorResponse = {
    error: { code, message: definition.message },
  };

  return Response.json(body, {
    status: definition.status,
    headers,
  });
}

export function createEventRateLimitResponse(retryAfterSeconds: number): Response {
  return createEventErrorResponse("RATE_LIMITED", {
    "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))),
  });
}

export function createEventSuccessResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: noStoreHeaders,
  });
}
