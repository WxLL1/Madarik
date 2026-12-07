import type { PoolConfig } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stubValidServerEnv, VALID_SERVER_ENV } from "@/lib/testing/server-env";

const poolSpies = vi.hoisted(() => ({
  configs: [] as Array<PoolConfig | undefined>,
  instances: [] as Array<{
    ended: boolean;
    ending: boolean;
    end: () => Promise<void>;
    emit: (event: string, ...args: unknown[]) => boolean;
    listenerCount: (event: string) => number;
  }>,
}));

vi.mock("pg", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pg")>();

  class SpyPool extends actual.Pool {
    constructor(config?: PoolConfig) {
      super(config);
      poolSpies.configs.push(config);
      poolSpies.instances.push(this as unknown as (typeof poolSpies.instances)[number]);
    }
  }

  return {
    ...actual,
    Pool: SpyPool,
  };
});

afterEach(async () => {
  const globalStore = globalThis as Record<string, unknown>;
  const devPool = globalStore.__madarikAuthPool as
    { ended?: boolean; ending?: boolean; end?: () => Promise<void> } | undefined;
  delete globalStore.__madarikAuthPool;
  delete globalStore.__madarikAuthPoolUrl;

  if (devPool && !devPool.ended && !devPool.ending) {
    await devPool.end?.().catch(() => {});
  }

  for (const instance of poolSpies.instances) {
    if (!instance.ended && !instance.ending) {
      await instance.end().catch(() => {});
    }
  }

  poolSpies.configs.length = 0;
  poolSpies.instances.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth instance", () => {
  it("disables email + password, enables OAuth account linking, configures database rate limiting with Vercel IP headers, and builds the origin config from the site URL", async () => {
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
    expect(auth.options.rateLimit).toEqual({ storage: "database" });
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual([
      "x-vercel-forwarded-for",
      "x-real-ip",
    ]);
  });

  it("exposes the request handler and Proxy traps the catch-all route and session helper rely on", async () => {
    stubValidServerEnv();
    const { auth } = await import("./auth");

    expect("handler" in auth).toBe(true);
    expect(typeof auth.handler).toBe("function");
    expect(typeof auth.api.getSession).toBe("function");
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

  it("defers env validation and Pool initialization until auth is accessed, then fails loudly if auth env is missing", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.madarik.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "a".repeat(24));
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "b".repeat(24));
    vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-01-01");

    const authModule = await import("./auth");

    expect(poolSpies.configs).toHaveLength(0);
    expect(() => authModule.getAuth()).toThrow(/متغيرات بيئة الخادم/);
    expect(() => authModule.auth.handler).toThrow(/متغيرات بيئة الخادم/);
    expect(poolSpies.configs).toHaveLength(0);
  });

  it("lazily creates a serverless-safe Pool once and reuses the auth instance", async () => {
    stubValidServerEnv();
    const { getAuth } = await import("./auth");

    expect(poolSpies.configs).toHaveLength(0);

    const first = getAuth();
    const second = getAuth();

    expect(second).toBe(first);
    expect(poolSpies.configs).toHaveLength(1);
    expect(poolSpies.configs[0]).toEqual({
      connectionString: VALID_SERVER_ENV.AUTH_DATABASE_URL,
      max: 2,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: true,
    });
    expect(poolSpies.instances[0]?.listenerCount("error")).toBe(1);
  });

  it("handles idle Postgres pool errors safely without leaking client details", async () => {
    stubValidServerEnv();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getAuth } = await import("./auth");

    getAuth();
    const pool = poolSpies.instances[0];
    const idleError = Object.assign(new Error("idle client disconnected"), {
      client: { connectionParameters: { password: "super-secret-password" } },
    });

    expect(() => pool?.emit("error", idleError)).not.toThrow();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "[auth] Postgres pool error:",
      "idle client disconnected",
    );
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("super-secret-password");
  });

  it("reuses the globalThis Postgres Pool across module reloads in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    stubValidServerEnv();

    const firstImport = await import("./auth");
    firstImport.getAuth();
    expect(poolSpies.instances).toHaveLength(1);

    vi.resetModules();

    const secondImport = await import("./auth");
    secondImport.getAuth();
    expect(poolSpies.instances).toHaveLength(1);
    expect(poolSpies.instances[0]?.listenerCount("error")).toBe(1);
  });

  it("caches auth and Pool at module scope in production without writing to globalThis", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://madarik.example");
    stubValidServerEnv();

    const { getAuth } = await import("./auth");
    const first = getAuth();
    const second = getAuth();

    expect(second).toBe(first);
    expect(poolSpies.instances).toHaveLength(1);
    expect((globalThis as Record<string, unknown>).__madarikAuthPool).toBeUndefined();
  });
});
