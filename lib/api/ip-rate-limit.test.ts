import { describe, expect, it, vi } from "vitest";

import {
  DistributedRateLimiter,
  FixedWindowRateLimiter,
  getRateLimitKey,
} from "./ip-rate-limit";

describe("getRateLimitKey", () => {
  it("prefers the Vercel forwarding header and its first valid address", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "invalid, 203.0.113.8, 198.51.100.2",
      "x-forwarded-for": "198.51.100.9",
      "x-real-ip": "198.51.100.10",
    });

    expect(getRateLimitKey(headers)).toBe("203.0.113.8");
  });

  it("supports IPv6 and falls back to the other proxy headers", () => {
    expect(getRateLimitKey(new Headers({ "x-forwarded-for": "2001:db8::1" }))).toBe(
      "2001:db8::1",
    );
    expect(getRateLimitKey(new Headers({ "x-real-ip": "198.51.100.11" }))).toBe(
      "198.51.100.11",
    );
  });

  it("uses a shared limited bucket when no valid address is available", () => {
    expect(getRateLimitKey(new Headers())).toBe("unknown");
    expect(getRateLimitKey(new Headers({ "x-forwarded-for": "not-an-ip" }))).toBe(
      "unknown",
    );
  });
});

describe("FixedWindowRateLimiter", () => {
  it("allows the configured number of requests and rejects the next one", () => {
    const limiter = new FixedWindowRateLimiter(2, 60_000);

    expect(limiter.consume("ip", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("ip", 2_000)).toEqual({ allowed: true });
    expect(limiter.consume("ip", 31_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it("keeps independent buckets for different client addresses", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);

    expect(limiter.consume("first", 0).allowed).toBe(true);
    expect(limiter.consume("first", 0).allowed).toBe(false);
    expect(limiter.consume("second", 0).allowed).toBe(true);
  });

  it("starts a fresh window at the exact boundary", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);

    expect(limiter.consume("ip", 5_000).allowed).toBe(true);
    expect(limiter.consume("ip", 64_999).allowed).toBe(false);
    expect(limiter.consume("ip", 65_000)).toEqual({ allowed: true });
  });

  it("recovers if the system clock moves backwards", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);

    expect(limiter.consume("ip", 60_000).allowed).toBe(true);
    expect(limiter.consume("ip", 1_000)).toEqual({ allowed: true });
  });

  it("evicts expired and oldest buckets so tracked keys never exceed maxEntries", () => {
    const limiter = new FixedWindowRateLimiter(2, 60_000, 3);

    expect(limiter.consume("a", 1_000).allowed).toBe(true);
    expect(limiter.consume("b", 1_000).allowed).toBe(true);
    expect(limiter.consume("c", 1_000).allowed).toBe(true);
    expect(limiter.size).toBe(3);

    // Adding a 4th key within the same window evicts the oldest active key ("a").
    expect(limiter.consume("d", 1_000).allowed).toBe(true);
    expect(limiter.size).toBe(3);
  });
});

describe("DistributedRateLimiter", () => {
  it("prefers Upstash Redis when configured and preserves Retry-After on rejection", async () => {
    const limitMock = vi
      .fn()
      .mockResolvedValueOnce({
        success: true,
        limit: 5,
        remaining: 4,
        reset: Date.now() + 30_000,
        pending: Promise.resolve(),
      })
      .mockResolvedValueOnce({
        success: false,
        limit: 5,
        remaining: 0,
        reset: Date.now() + 19_200,
        pending: Promise.resolve(),
      });

    const limiter = new DistributedRateLimiter("test_upstash", 5, 60_000, {
      upstashLimiter: { limit: limitMock },
    });

    expect(await limiter.consume("user:1")).toEqual({ allowed: true });
    const blocked = await limiter.consume("user:1");
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(19);
    }
    expect(limitMock).toHaveBeenCalledTimes(2);
  });

  it("uses atomic Postgres RPC when Upstash is absent and falls back on error", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: { allowed: true, remaining: 1, retry_after_seconds: 0 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { allowed: false, remaining: 0, retry_after_seconds: 42 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "connection lost" },
      });

    vi.spyOn(console, "warn").mockImplementation(() => {});
    const limiter = new DistributedRateLimiter("test_pg", 2, 60_000, {
      postgresRpc: rpcMock,
      maxEntries: 50,
    });

    expect(await limiter.consume("ip:1.2.3.4")).toEqual({ allowed: true });
    expect(await limiter.consume("ip:1.2.3.4")).toEqual({
      allowed: false,
      retryAfterSeconds: 42,
    });
    // Third call hits RPC error and degrades safely to bounded in-memory limiter.
    expect(await limiter.consume("ip:1.2.3.4")).toEqual({ allowed: true });
    vi.restoreAllMocks();
  });
});
