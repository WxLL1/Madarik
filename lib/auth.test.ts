import { afterEach, describe, expect, it, vi } from "vitest";

import { stubValidServerEnv } from "@/lib/testing/server-env";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth instance", () => {
  it("disables email + password, enables OAuth account linking, and builds the origin config from the site URL", async () => {
    stubValidServerEnv();
    const { auth } = await import("./auth");

    expect(auth.options.emailAndPassword?.enabled).toBe(false);
    expect(auth.options.account?.accountLinking).toEqual({
      enabled: true,
      trustedProviders: ["google", "github"],
      requireLocalEmailVerified: false,
    });
    expect(auth.options.onAPIError?.errorURL).toBe("/signin");
    expect(auth.options.session?.cookieCache).toEqual({
      enabled: true,
      maxAge: 300,
    });
    expect(auth.options.baseURL).toBe("http://localhost:3000");
    expect(auth.options.trustedOrigins).toContain("http://localhost:3000");
  });

  it("exposes the request handler the catch-all route delegates to", async () => {
    stubValidServerEnv();
    const { auth } = await import("./auth");

    expect(typeof auth.handler).toBe("function");
  });

  it("enables a social provider only when both of its credentials exist", async () => {
    stubValidServerEnv();
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const { auth } = await import("./auth");

    expect(auth.options.socialProviders?.google).toEqual({
      clientId: "google-id",
      clientSecret: "google-secret",
    });
    expect(auth.options.socialProviders?.github).toBeUndefined();
  });

  it("enables no social providers when no credentials exist", async () => {
    stubValidServerEnv();
    const { auth } = await import("./auth");

    expect(auth.options.socialProviders).toEqual({});
  });

  it("fails loudly with the Arabic env error when the auth env is missing", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.madarik.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "a".repeat(24));
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "b".repeat(24));
    vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-01-01");

    await expect(() => import("./auth")).rejects.toThrow(/متغيرات بيئة الخادم/);
  });
});
