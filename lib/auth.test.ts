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
  it("disables email + password, enables OAuth account linking, enables deleteUser, pins session/cookieCache options, wires nextCookies, and configures database rate limiting", async () => {
    stubValidServerEnv();
    const {
      auth,
      SESSION_COOKIE_CACHE_MAX_AGE_SECONDS,
      SESSION_EXPIRES_IN_SECONDS,
      SESSION_FRESH_AGE_SECONDS,
      SESSION_UPDATE_AGE_SECONDS,
    } = await import("./auth");

    expect(auth.options.emailAndPassword?.enabled).toBe(false);
    expect(auth.options.user?.deleteUser?.enabled).toBe(true);
    expect(auth.options.account?.accountLinking).toEqual({
      enabled: true,
      trustedProviders: ["google", "github"],
      requireLocalEmailVerified: false,
    });
    expect(auth.options.onAPIError?.errorURL).toBe("/signin");
    expect(auth.options.session).toMatchObject({
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      freshAge: SESSION_FRESH_AGE_SECONDS,
      cookieCache: {
        enabled: true,
        maxAge: SESSION_COOKIE_CACHE_MAX_AGE_SECONDS,
      },
    });
    expect(auth.options.session?.cookieCache).toEqual({
      enabled: true,
      maxAge: 300,
    });
    expect(auth.options.plugins?.map((plugin) => plugin.id)).toContain("next-cookies");
    expect(auth.options.baseURL).toBe("http://localhost:3000");
    expect(auth.options.trustedOrigins).toContain("http://localhost:3000");
    expect(auth.options.rateLimit).toEqual({ storage: "database" });
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual([
      "x-vercel-forwarded-for",
      "x-real-ip",
    ]);
  });

  it("auto-provisions a safe Arabic profiles row in databaseHooks.user.create.after and absorbs DB errors gracefully", async () => {
    stubValidServerEnv();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getAuth } = await import("./auth");

    const instance = getAuth();
    const pool = poolSpies.instances[0] as unknown as {
      query: (sql: string, params?: unknown[]) => Promise<unknown>;
    };
    const querySpy = vi
      .spyOn(pool, "query")
      .mockResolvedValue({ rows: [], rowCount: 1 });

    const afterCreate = instance.options.databaseHooks?.user?.create?.after;
    expect(typeof afterCreate).toBe("function");

    await afterCreate?.({
      id: "user-latin-1",
      name: "octocat\u202E",
      email: "octocat@example.com",
      emailVerified: true,
      image: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(querySpy).toHaveBeenCalledTimes(1);
    const [sql, params] = querySpy.mock.calls[0]!;
    expect(sql).toContain("insert into public.profiles");
    expect(sql).toContain("on conflict (id) do nothing");
    expect(params?.[0]).toBe("user-latin-1");
    expect(String(params?.[1])).toMatch(/^لاعب [0-9]{4}$/);
    expect(params?.[2]).toBe("Asia/Riyadh");

    querySpy.mockRejectedValueOnce(new Error("transient db failure"));
    await expect(
      afterCreate?.({
        id: "user-ar-2",
        name: "سارة",
        email: "sara@example.com",
        emailVerified: true,
        image: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("verifies cookieCache behavior on revokeOtherSessions and deleteUser", async () => {
    const { betterAuth } = await import("better-auth");
    const { memoryAdapter } = await import("better-auth/adapters/memory");

    const db: Record<string, Array<Record<string, unknown>>> = {
      user: [],
      session: [],
      account: [],
      verification: [],
    };
    const adapter = memoryAdapter(db);
    const testAuth = betterAuth({
      baseURL: "http://localhost:3000",
      secret: "0123456789abcdef0123456789abcdef",
      database: adapter,
      user: { deleteUser: { enabled: true } },
      session: {
        expiresIn: 60 * 60 * 24 * 7,
        updateAge: 60 * 60 * 24,
        freshAge: 60 * 60 * 24,
        cookieCache: { enabled: true, maxAge: 300 },
      },
    });

    const ctx = await testAuth.$context;
    const createdUser = await ctx.internalAdapter.createUser(
      {
        email: "player@madarik.example",
        name: "سارة",
        emailVerified: true,
      },
      {
        method: "oauth",
        oauth: { providerId: "google" },
      },
    );
    const sessionA = await ctx.internalAdapter.createSession(createdUser.id);
    const sessionB = await ctx.internalAdapter.createSession(createdUser.id);

    const cookieHeaderFromSetCookies = (setCookies: string[]): string =>
      setCookies
        .map((entry) => entry.split(";", 1)[0])
        .filter(Boolean)
        .join("; ");

    // Prime Device A and Device B cookie caches via /get-session.
    const { createHmac } = await import("node:crypto");
    const primeSession = async (token: string) => {
      const sig = createHmac("sha256", ctx.secret).update(token).digest("base64");
      const rawCookie = `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(`${token}.${sig}`)}`;
      const res = await testAuth.handler(
        new Request("http://localhost:3000/api/auth/get-session", {
          headers: { cookie: rawCookie },
        }),
      );
      expect(res.status).toBe(200);
      const setCookies =
        typeof res.headers.getSetCookie === "function"
          ? res.headers.getSetCookie()
          : [];
      const merged = [rawCookie, cookieHeaderFromSetCookies(setCookies)]
        .filter(Boolean)
        .join("; ");
      return merged;
    };

    const deviceACookies = await primeSession(sessionA.token);
    const deviceBCookies = await primeSession(sessionB.token);
    expect(deviceBCookies).toContain(ctx.authCookies.sessionData.name);

    // Device A revokes all other sessions.
    const revokeRes = await testAuth.handler(
      new Request("http://localhost:3000/api/auth/revoke-other-sessions", {
        method: "POST",
        headers: {
          cookie: deviceACookies,
          origin: "http://localhost:3000",
        },
      }),
    );
    expect(revokeRes.status).toBe(200);
    expect(db.session).toHaveLength(1);
    expect(db.session[0]?.token).toBe(sessionA.token);

    // Device B still holds its short-lived cookieCache until maxAge, so
    // cached get-session reads the cookie cache while authoritative
    // disableCookieCache=true rejects the revoked session immediately.
    const deviceBCached = await testAuth.api.getSession({
      headers: new Headers({ cookie: deviceBCookies }),
    });
    expect(deviceBCached?.user.id).toBe(createdUser.id);

    const deviceBAuthoritative = await testAuth.api.getSession({
      headers: new Headers({ cookie: deviceBCookies }),
      query: { disableCookieCache: true },
    });
    expect(deviceBAuthoritative).toBeNull();

    // Sensitive Device B action (delete-user) also rejects immediately because it checks DB.
    const deviceBDelete = await testAuth.handler(
      new Request("http://localhost:3000/api/auth/delete-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: deviceBCookies,
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(deviceBDelete.status).toBe(401);

    // Device A deletes the user and receives expired session_token + session_data cookies.
    const deleteRes = await testAuth.handler(
      new Request("http://localhost:3000/api/auth/delete-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: deviceACookies,
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(deleteRes.status).toBe(200);
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);

    const deleteSetCookies =
      typeof deleteRes.headers.getSetCookie === "function"
        ? deleteRes.headers.getSetCookie().join("\n")
        : (deleteRes.headers.get("set-cookie") ?? "");
    expect(deleteSetCookies).toContain(ctx.authCookies.sessionToken.name);
    expect(deleteSetCookies).toContain(ctx.authCookies.sessionData.name);
    expect(deleteSetCookies).toContain("Max-Age=0");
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
