import { connection } from "next/server";

import {
  EVENT_RATE_LIMIT_MAX_REQUESTS,
  EVENT_RATE_LIMIT_WINDOW_MS,
  createEventErrorResponse,
  createEventSuccessResponse,
  toEventInsert,
} from "@/lib/api/events";
import { analyticsEventSchema } from "@/lib/api/event-schemas";
import { FixedWindowRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const rateLimiter = new FixedWindowRateLimiter(
  EVENT_RATE_LIMIT_MAX_REQUESTS,
  EVENT_RATE_LIMIT_WINDOW_MS,
);

export async function POST(request: Request): Promise<Response> {
  await connection();

  try {
    const rateLimit = rateLimiter.consume(getRateLimitKey(request.headers));
    if (!rateLimit.allowed) {
      return createEventErrorResponse("RATE_LIMITED", {
        "Retry-After": String(rateLimit.retryAfterSeconds),
      });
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
      return createEventErrorResponse("EVENT_UNAVAILABLE");
    }

    return createEventSuccessResponse();
  } catch {
    return createEventErrorResponse("INTERNAL_ERROR");
  }
}
