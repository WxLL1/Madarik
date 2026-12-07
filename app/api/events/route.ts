import { connection } from "next/server";

import {
  EVENT_RATE_LIMIT_MAX_REQUESTS,
  EVENT_RATE_LIMIT_WINDOW_MS,
  createEventErrorResponse,
  createEventRateLimitResponse,
  createEventSuccessResponse,
  toEventInsert,
} from "@/lib/api/events";
import { analyticsEventSchema } from "@/lib/api/event-schemas";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { logServerError } from "@/lib/api/server-log";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const rateLimiter = new DistributedRateLimiter(
  "events",
  EVENT_RATE_LIMIT_MAX_REQUESTS,
  EVENT_RATE_LIMIT_WINDOW_MS,
);

export async function POST(request: Request): Promise<Response> {
  await connection();

  try {
    const rateLimit = await rateLimiter.consume(
      `ip:${getRateLimitKey(request.headers)}`,
    );
    if (!rateLimit.allowed) {
      return createEventRateLimitResponse(rateLimit.retryAfterSeconds);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return createEventErrorResponse("INVALID_EVENT");
    }

    const event = analyticsEventSchema.safeParse(body);
    if (!event.success) {
      return createEventErrorResponse("INVALID_EVENT");
    }

    const { error } = await createSupabaseServiceRoleClient()
      .from("events")
      .insert(toEventInsert(event.data));

    if (error) {
      logServerError(
        {
          event: "events_insert_failed",
          route: "/api/events",
          code: "EVENT_UNAVAILABLE",
        },
        error,
      );
      return createEventErrorResponse("EVENT_UNAVAILABLE");
    }

    return createEventSuccessResponse();
  } catch (error) {
    logServerError(
      {
        event: "events_route_unhandled_error",
        route: "/api/events",
        code: "INTERNAL_ERROR",
      },
      error,
    );
    return createEventErrorResponse("INTERNAL_ERROR");
  }
}
