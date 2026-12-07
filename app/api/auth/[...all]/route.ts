import { toNextJsHandler } from "better-auth/next-js";

import { createRateLimitErrorResponse } from "@/lib/api/game-errors";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { auth } from "@/lib/auth";

const authRateLimiter = new DistributedRateLimiter("auth", 60, 60_000);
const authHandlers = toNextJsHandler(auth);

async function handleWithAuthRateLimit(
  request: Request,
  handler: (request: Request) => Promise<Response>,
): Promise<Response> {
  const rateLimit = await authRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const response = await handler(request);
  if (response.status === 429 && !response.headers.has("Retry-After")) {
    const headers = new Headers(response.headers);
    headers.set("Retry-After", headers.get("X-Retry-After") ?? "10");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
}

export async function GET(request: Request): Promise<Response> {
  return handleWithAuthRateLimit(request, authHandlers.GET);
}

export async function POST(request: Request): Promise<Response> {
  return handleWithAuthRateLimit(request, authHandlers.POST);
}
