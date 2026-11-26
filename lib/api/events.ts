import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import type { Database } from "@/lib/supabase/database.types";

export const EVENT_RATE_LIMIT_MAX_REQUESTS = 30;
export const EVENT_RATE_LIMIT_WINDOW_MS = 60_000;

const puzzleDateSchema = z.iso.date();
const emptyPropsSchema = z.strictObject({});

const firstVisitEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("first_visit"),
  props: emptyPropsSchema,
});

const dailyStartedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_started"),
  props: emptyPropsSchema,
  puzzleDate: puzzleDateSchema,
});

const dailyFinishedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_finished"),
  props: z.strictObject({
    result: z.enum(["won", "lost"]),
    mistakes: z.number().int().nonnegative().max(MAX_DAILY_MISTAKES),
    timeMs: z.number().refine(Number.isFinite, "Must be a finite number").nonnegative(),
  }),
  puzzleDate: puzzleDateSchema,
});

const shareClickedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("share_clicked"),
  props: emptyPropsSchema,
  puzzleDate: puzzleDateSchema,
});

const matrixPlayedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("matrix_played"),
  props: z.strictObject({
    level: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  }),
});

export const analyticsEventSchema = z.discriminatedUnion("event", [
  firstVisitEventSchema,
  dailyStartedEventSchema,
  dailyFinishedEventSchema,
  shareClickedEventSchema,
  matrixPlayedEventSchema,
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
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

  const body: EventErrorResponse = {
    error: { code, message: definition.message },
  };

  return Response.json(body, {
    status: definition.status,
    headers,
  });
}

export function createEventSuccessResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: noStoreHeaders,
  });
}
