import { afterEach, describe, expect, it, vi } from "vitest";

import { anonIdSchema, generateAnonId } from "./anon-id";

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("generateAnonId", () => {
  it("returns the UUID produced by crypto.randomUUID", () => {
    const randomUUID = vi.fn(() => "123e4567-e89b-42d3-a456-426614174000");
    vi.stubGlobal("crypto", { randomUUID });

    expect(generateAnonId()).toBe("123e4567-e89b-42d3-a456-426614174000");
    expect(randomUUID).toHaveBeenCalledOnce();
  });

  it("rejects a malformed value from crypto.randomUUID", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "local" });

    expect(() => generateAnonId()).toThrow();
  });

  it("falls back to crypto.getRandomValues with version and variant bits", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (target: Uint8Array) => target.fill(0),
    });

    expect(generateAnonId()).toBe("00000000-0000-4000-8000-000000000000");
  });

  it("generates a valid version 4 UUID with the platform implementation", () => {
    const anonId = generateAnonId();

    expect(anonIdSchema.safeParse(anonId).success).toBe(true);
    expect(anonId).toMatch(UUID_V4_PATTERN);
  });

  it("throws when web crypto is unavailable", () => {
    vi.stubGlobal("crypto", undefined);

    expect(() => generateAnonId()).toThrow(/Web Crypto is unavailable/);
  });
});
