import "server-only";

import { isIP } from "node:net";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { logServerWarn } from "@/lib/api/server-log";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const UNKNOWN_CLIENT_KEY = "unknown";
const CLIENT_IP_HEADERS = [
  "x-vercel-forwarded-for",
  "x-forwarded-for",
  "x-real-ip",
] as const;

export const DEFAULT_RATE_LIMIT_MAX_ENTRIES = 10_000;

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
 * Bounded process-local fixed-window limiter. Used as a memory-safe fallback
 * when neither Upstash Redis nor Postgres RPC is reachable (and in Vitest unit tests).
 */
export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private lastPrunedAt = Number.NEGATIVE_INFINITY;
  private readonly maxEntries: number;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    maxEntries: number = DEFAULT_RATE_LIMIT_MAX_ENTRIES,
  ) {
    if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) {
      throw new RangeError("Rate limit maxRequests must be a positive safe integer.");
    }
    if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
      throw new RangeError("Rate limit windowMs must be a positive safe integer.");
    }
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError("Rate limit maxEntries must be a positive safe integer.");
    }
    this.maxEntries = maxEntries;
  }

  get size(): number {
    return this.buckets.size;
  }

  clear(): void {
    this.buckets.clear();
    this.lastPrunedAt = Number.NEGATIVE_INFINITY;
  }

  consume(key: string, now: number = Date.now()): RateLimitResult {
    if (!Number.isFinite(now)) {
      throw new RangeError("Rate limit time must be finite.");
    }

    this.pruneExpiredBuckets(now, false);
    const bucket = this.buckets.get(key);

    if (
      !bucket ||
      now < bucket.windowStartedAt ||
      now - bucket.windowStartedAt >= this.windowMs
    ) {
      if (bucket) {
        this.buckets.delete(key);
      }

      if (this.buckets.size >= this.maxEntries) {
        this.pruneExpiredBuckets(now, true);
      }

      while (this.buckets.size >= this.maxEntries) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        this.buckets.delete(oldestKey);
      }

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

    // Refresh insertion order so active keys remain hotter than stale ones.
    this.buckets.delete(key);
    this.buckets.set(key, {
      windowStartedAt: bucket.windowStartedAt,
      count: bucket.count + 1,
    });
    return { allowed: true };
  }

  private pruneExpiredBuckets(now: number, force: boolean): void {
    if (!force && now >= this.lastPrunedAt && now - this.lastPrunedAt < this.windowMs) {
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

type PostgresRateLimitRpc = (
  fn: "check_rate_limit",
  args: {
    p_key: string;
    p_max_requests: number;
    p_window_ms: number;
  },
) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

export interface DistributedRateLimiterOptions {
  readonly maxEntries?: number;
  /** Allows unit tests to inject a mock Postgres RPC client explicitly. */
  readonly postgresRpc?: PostgresRateLimitRpc;
  /** Allows unit tests to inject a custom Upstash Ratelimit instance. */
  readonly upstashLimiter?: Pick<Ratelimit, "limit">;
}

function toUpstashDuration(windowMs: number): Duration {
  if (windowMs % 1_000 === 0) {
    return `${windowMs / 1_000} s` as Duration;
  }
  return `${windowMs} ms` as Duration;
}

const activeLimiters = new Set<DistributedRateLimiter>();
let cachedRedisSignature: string | null = null;
let cachedRedisClient: Redis | null = null;

function getConfiguredUpstashRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }

  const signature = `${url}\u0000${token}`;
  if (cachedRedisClient && cachedRedisSignature === signature) {
    return cachedRedisClient;
  }

  cachedRedisClient = new Redis({ url, token });
  cachedRedisSignature = signature;
  return cachedRedisClient;
}

function parsePostgresRateLimitResponse(data: unknown): RateLimitResult | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const candidate = data as Record<string, unknown>;
  if (typeof candidate.allowed !== "boolean") {
    return null;
  }
  if (candidate.allowed) {
    return { allowed: true };
  }
  const rawRetry = candidate.retry_after_seconds;
  const retryAfterSeconds =
    typeof rawRetry === "number" && Number.isFinite(rawRetry) && rawRetry >= 1
      ? Math.ceil(rawRetry)
      : 1;
  return { allowed: false, retryAfterSeconds };
}

/**
 * Distributed fixed-window limiter used across all API routes:
 * 1) Upstash Redis (`@upstash/ratelimit`) when UPSTASH_REDIS_REST_URL + TOKEN exist;
 * 2) Atomic Postgres RPC (`check_rate_limit`) in non-test environments or when injected;
 * 3) Bounded in-memory `FixedWindowRateLimiter` (`maxEntries`) as last-resort fallback.
 */
export class DistributedRateLimiter {
  private readonly fallback: FixedWindowRateLimiter;
  private cachedUpstashSignature: string | null = null;
  private cachedUpstashLimiter: Pick<Ratelimit, "limit"> | null = null;

  constructor(
    private readonly scope: string,
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly options: DistributedRateLimiterOptions = {},
  ) {
    if (!scope || scope.includes(":")) {
      throw new RangeError("Rate limit scope must be non-empty and free of colons.");
    }
    this.fallback = new FixedWindowRateLimiter(
      maxRequests,
      windowMs,
      options.maxEntries ?? DEFAULT_RATE_LIMIT_MAX_ENTRIES,
    );
    activeLimiters.add(this);
  }

  clearFallback(): void {
    this.fallback.clear();
  }

  private resolveUpstashLimiter(): Pick<Ratelimit, "limit"> | null {
    if (this.options.upstashLimiter) {
      return this.options.upstashLimiter;
    }

    const redis = getConfiguredUpstashRedis();
    if (!redis) {
      return null;
    }

    const signature = cachedRedisSignature;
    if (this.cachedUpstashLimiter && this.cachedUpstashSignature === signature) {
      return this.cachedUpstashLimiter;
    }

    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(
        this.maxRequests,
        toUpstashDuration(this.windowMs),
      ),
      prefix: `madarik:rl:${this.scope}`,
      analytics: false,
      timeout: 1_000,
    });
    this.cachedUpstashLimiter = limiter;
    this.cachedUpstashSignature = signature;
    return limiter;
  }

  private canUseDefaultPostgresRpc(): boolean {
    if (process.env.VITEST === "true") {
      return false;
    }
    return Boolean(
      process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    );
  }

  async consume(key: string): Promise<RateLimitResult> {
    const namespacedKey = `${this.scope}:${key}`;
    const upstash = this.resolveUpstashLimiter();

    if (upstash) {
      try {
        const result = await upstash.limit(key);
        if (result.pending && typeof result.pending.catch === "function") {
          result.pending.catch(() => {});
        }
        if (result.reason !== "timeout") {
          if (result.success) {
            return { allowed: true };
          }
          return {
            allowed: false,
            retryAfterSeconds: Math.max(
              1,
              Math.ceil((result.reset - Date.now()) / 1_000),
            ),
          };
        }
        logServerWarn(
          {
            event: "rate_limit_upstash_timeout",
            details: { scope: this.scope },
          },
          new Error("Upstash ratelimit request timed out"),
        );
      } catch (error) {
        logServerWarn(
          {
            event: "rate_limit_upstash_fallback",
            details: { scope: this.scope },
          },
          error,
        );
      }
    }

    const rpc =
      this.options.postgresRpc ??
      (this.canUseDefaultPostgresRpc()
        ? (fn, args) =>
            createSupabaseServiceRoleClient().rpc(fn, args) as unknown as Promise<{
              data: unknown;
              error: { message: string } | null;
            }>
        : null);

    if (rpc) {
      try {
        const { data, error } = await rpc("check_rate_limit", {
          p_key: namespacedKey,
          p_max_requests: this.maxRequests,
          p_window_ms: this.windowMs,
        });
        if (!error) {
          const parsed = parsePostgresRateLimitResponse(data);
          if (parsed !== null) {
            return parsed;
          }
        }
        logServerWarn(
          {
            event: "rate_limit_postgres_fallback",
            details: { scope: this.scope },
          },
          error ?? new Error("Malformed check_rate_limit RPC response"),
        );
      } catch (error) {
        logServerWarn(
          {
            event: "rate_limit_postgres_fallback",
            details: { scope: this.scope },
          },
          error,
        );
      }
    }

    return this.fallback.consume(key);
  }
}

/** Clears all in-process fallback buckets across limiters (for unit tests only). */
export function clearDistributedRateLimitFallbacksForTests(): void {
  for (const limiter of activeLimiters) {
    limiter.clearFallback();
  }
}
