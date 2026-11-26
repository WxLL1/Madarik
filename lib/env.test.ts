import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("publicEnv", () => {
  it("falls back to the local dev origin when no site URL is set", async () => {
    const { publicEnv } = await import("./env");

    expect(publicEnv.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("rejects an invalid site URL with a readable Arabic error", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "not-a-url");

    await expect(() => import("./env")).rejects.toThrow(/متغيرات البيئة العامة/);
  });
});

describe("getServerEnv", () => {
  const validKeys = {
    SUPABASE_ANON_KEY: "a".repeat(24),
    SUPABASE_SERVICE_ROLE_KEY: "b".repeat(24),
    MADARIK_LAUNCH_DATE: "2026-01-01",
  };

  it("returns the parsed server secrets", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.madarik.supabase.co");
    for (const [key, value] of Object.entries(validKeys)) {
      vi.stubEnv(key, value);
    }

    const { getServerEnv } = await import("./env.server");
    const env = getServerEnv();

    expect(env.SUPABASE_URL).toBe("https://db.madarik.supabase.co");
    expect(env.MADARIK_LAUNCH_DATE).toBe("2026-01-01");
  });

  it("throws a readable Arabic error when a secret is missing", async () => {
    for (const [key, value] of Object.entries(validKeys)) {
      vi.stubEnv(key, value);
    }

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });

  it("rejects a malformed launch date", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.madarik.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", validKeys.SUPABASE_ANON_KEY);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", validKeys.SUPABASE_SERVICE_ROLE_KEY);
    vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-1-1");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });
});
