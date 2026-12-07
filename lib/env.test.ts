import { afterEach, describe, expect, it, vi } from "vitest";

import { stubValidServerEnv, VALID_SERVER_ENV } from "@/lib/testing/server-env";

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
  it("returns the parsed server secrets", async () => {
    stubValidServerEnv();

    const { getServerEnv } = await import("./env.server");
    const env = getServerEnv();

    expect(env.SUPABASE_URL).toBe("https://db.madarik.supabase.co");
    expect(env.MADARIK_LAUNCH_DATE).toBe("2026-01-01");
    expect(env.AUTH_DATABASE_URL).toBe(
      "postgresql://postgres:secret@localhost:5432/postgres",
    );
    expect(env.BETTER_AUTH_SECRET).toBe(VALID_SERVER_ENV.BETTER_AUTH_SECRET);
  });

  it("throws a readable Arabic error when a secret is missing", async () => {
    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });

  it("rejects a malformed launch date", async () => {
    stubValidServerEnv();
    vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-1-1");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });

  it("rejects a non-postgres auth database URL", async () => {
    stubValidServerEnv();
    vi.stubEnv("AUTH_DATABASE_URL", "https://db.madarik.supabase.co");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });

  it("rejects a short better-auth secret", async () => {
    stubValidServerEnv();
    vi.stubEnv("BETTER_AUTH_SECRET", "short-secret");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/متغيرات بيئة الخادم/);
  });

  it("treats unset or empty MADARIK_GAME_SIGNING_SECRET as undefined and validates >= 32 chars when set", async () => {
    stubValidServerEnv();
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", "");

    const firstMod = await import("./env.server");
    expect(firstMod.getServerEnv().MADARIK_GAME_SIGNING_SECRET).toBeUndefined();

    vi.resetModules();
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", "too-short");
    const secondMod = await import("./env.server");
    expect(() => secondMod.getServerEnv()).toThrow(/متغيرات بيئة الخادم/);

    vi.resetModules();
    const dedicated = "dedicated-game-signing-secret-0123456789";
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", dedicated);
    const thirdMod = await import("./env.server");
    expect(thirdMod.getServerEnv().MADARIK_GAME_SIGNING_SECRET).toBe(dedicated);
  });

  it("rejects a half-configured google provider pair", async () => {
    stubValidServerEnv();
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/GOOGLE_CLIENT_SECRET/);
  });

  it("rejects a half-configured github provider pair", async () => {
    stubValidServerEnv();
    vi.stubEnv("GITHUB_CLIENT_SECRET", "github-secret");

    const { getServerEnv } = await import("./env.server");

    expect(() => getServerEnv()).toThrow(/GITHUB_CLIENT_ID/);
  });
});

describe("resolveSocialProviders", () => {
  it("enables google and github only when both credentials exist", async () => {
    stubValidServerEnv();
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    vi.stubEnv("GITHUB_CLIENT_ID", "github-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "github-secret");

    const { getServerEnv, resolveSocialProviders } = await import("./env.server");

    expect(resolveSocialProviders(getServerEnv())).toEqual({
      google: { clientId: "google-id", clientSecret: "google-secret" },
      github: { clientId: "github-id", clientSecret: "github-secret" },
    });
  });

  it("resolves no providers when no credentials exist", async () => {
    stubValidServerEnv();

    const { getServerEnv, resolveSocialProviders } = await import("./env.server");

    expect(resolveSocialProviders(getServerEnv())).toEqual({});
  });

  it("treats an empty-string credential pair as absent", async () => {
    stubValidServerEnv();
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");

    const { getServerEnv, resolveSocialProviders } = await import("./env.server");

    expect(resolveSocialProviders(getServerEnv())).toEqual({});
  });
});
