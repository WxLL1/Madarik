import { isIP } from "node:net";

const UNKNOWN_CLIENT_KEY = "unknown";
const CLIENT_IP_HEADERS = [
  "x-vercel-forwarded-for",
  "x-forwarded-for",
  "x-real-ip",
] as const;

/** Returns the first valid address supplied by the hosting proxy. */
export function getRateLimitKey(headers: Headers): string {
  for (const header of CLIENT_IP_HEADERS) {
    const value = headers.get(header);
    if (!value) {
      continue;
    }

    for (const candidate of value.split(",")) {
      const address = candidate.trim();
      if (isIP(address) !== 0) {
        return address;
      }
    }
  }

  // Local development and non-Vercel hosts may not supply proxy IP headers.
  // Those callers share one bucket rather than bypassing the limit entirely.
  return UNKNOWN_CLIENT_KEY;
}

interface RateLimitBucket {
  windowStartedAt: number;
  count: number;
}

export type RateLimitResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

/**
 * Process-local fixed-window limiter. It is intentionally small and does not
 * coordinate counters across serverless instances, regions, or cold starts.
 */
export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private lastPrunedAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {
    if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) {
      throw new RangeError("Rate limit maxRequests must be a positive safe integer.");
    }
    if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
      throw new RangeError("Rate limit windowMs must be a positive safe integer.");
    }
  }

  consume(key: string, now: number = Date.now()): RateLimitResult {
    if (!Number.isFinite(now)) {
      throw new RangeError("Rate limit time must be finite.");
    }

    this.pruneExpiredBuckets(now);
    const bucket = this.buckets.get(key);

    if (
      !bucket ||
      now < bucket.windowStartedAt ||
      now - bucket.windowStartedAt >= this.windowMs
    ) {
      this.buckets.set(key, { windowStartedAt: now, count: 1 });
      return { allowed: true };
    }

    if (bucket.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((bucket.windowStartedAt + this.windowMs - now) / 1_000),
        ),
      };
    }

    bucket.count += 1;
    return { allowed: true };
  }

  private pruneExpiredBuckets(now: number): void {
    if (now >= this.lastPrunedAt && now - this.lastPrunedAt < this.windowMs) {
      return;
    }

    for (const [key, bucket] of this.buckets) {
      if (
        now < bucket.windowStartedAt ||
        now - bucket.windowStartedAt >= this.windowMs
      ) {
        this.buckets.delete(key);
      }
    }
    this.lastPrunedAt = now;
  }
}
