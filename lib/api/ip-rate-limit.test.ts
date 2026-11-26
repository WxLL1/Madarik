import { describe, expect, it } from "vitest";

import { FixedWindowRateLimiter, getRateLimitKey } from "./ip-rate-limit";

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
});
