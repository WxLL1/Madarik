import "server-only";

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { PostgresDialect } from "kysely";
import { Pool } from "pg";

import { logServerError } from "@/lib/api/server-log";
import { resolveProvisionedDisplayName } from "@/lib/auth-forms";
import { publicEnv } from "@/lib/env";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";

export const SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24; // 1 day
export const SESSION_FRESH_AGE_SECONDS = 60 * 60 * 24; // 1 day
export const SESSION_COOKIE_CACHE_MAX_AGE_SECONDS = 5 * 60; // 5 minutes

const AUTH_POOL_CONFIG = {
  max: 2,
  idleTimeoutMillis: 5_000,
  connectionTimeoutMillis: 5_000,
  allowExitOnIdle: true,
} as const;

const globalForAuth = globalThis as typeof globalThis & {
  __madarikAuthPool?: Pool;
  __madarikAuthPoolUrl?: string;
};

let cachedPool: Pool | undefined;
let cachedPoolUrl: string | undefined;

function createAuthPool(connectionString: string): Pool {
  const pool = new Pool({
    connectionString,
    ...AUTH_POOL_CONFIG,
  });

  // Prevent unhandled EventEmitter errors on idle backend drops; log only the
  // message because pg attaches `client` (with connection parameters) to idle errors.
  pool.on("error", (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[auth] Postgres pool error:", message);
  });

  return pool;
}

function getAuthPool(connectionString: string): Pool {
  if (process.env.NODE_ENV === "development") {
    if (
      globalForAuth.__madarikAuthPool &&
      globalForAuth.__madarikAuthPoolUrl === connectionString
    ) {
      return globalForAuth.__madarikAuthPool;
    }

    if (globalForAuth.__madarikAuthPool) {
      void globalForAuth.__madarikAuthPool.end().catch(() => {});
    }

    const pool = createAuthPool(connectionString);
    globalForAuth.__madarikAuthPool = pool;
    globalForAuth.__madarikAuthPoolUrl = connectionString;
    return pool;
  }

  if (cachedPool && cachedPoolUrl === connectionString) {
    return cachedPool;
  }

  if (cachedPool) {
    void cachedPool.end().catch(() => {});
  }

  const pool = createAuthPool(connectionString);
  cachedPool = pool;
  cachedPoolUrl = connectionString;
  return pool;
}

function createAuthInstance() {
  const env = getServerEnv();
  const pool = getAuthPool(env.AUTH_DATABASE_URL);

  return betterAuth({
    baseURL: publicEnv.NEXT_PUBLIC_SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: {
      dialect: new PostgresDialect({ pool }),
      type: "postgres",
    },
    emailAndPassword: {
      enabled: false,
    },
    socialProviders: resolveSocialProviders(env),
    user: {
      deleteUser: {
        enabled: true,
      },
    },
    // Both Google and GitHub verify account ownership, and email+password is
    // disabled so no new unverified credential accounts can be pre-registered.
    // Keeping requireLocalEmailVerified: false also allows any pre-existing
    // unverified local account to link on OAuth sign-in instead of failing with
    // account_not_linked.
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google", "github"],
        requireLocalEmailVerified: false,
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const displayName = resolveProvisionedDisplayName(user.name, user.id);
            try {
              await pool.query(
                `insert into public.profiles (id, display_name, timezone)
                 values ($1, $2, $3)
                 on conflict (id) do nothing`,
                [user.id, displayName, "Asia/Riyadh"],
              );
            } catch (error) {
              logServerError(
                {
                  event: "auth_profile_provision_failed",
                  code: "PROFILE_PROVISION_FAILED",
                },
                error,
              );
            }
          },
        },
      },
    },
    onAPIError: {
      errorURL: "/signin",
    },
    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      freshAge: SESSION_FRESH_AGE_SECONDS,
      cookieCache: {
        enabled: true,
        maxAge: SESSION_COOKIE_CACHE_MAX_AGE_SECONDS,
      },
    },
    trustedOrigins: [publicEnv.NEXT_PUBLIC_SITE_URL],
    // Vercel overwrites `x-vercel-forwarded-for` and `x-real-ip` with the
    // single client address; without them Better Auth falls back to a shared
    // `no-trusted-ip` 3-req/10s bucket across all users.
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["x-vercel-forwarded-for", "x-real-ip"],
      },
    },
    // Database-backed so the counters survive serverless instance recycling
    // (the `rateLimit` table is deny-by-default like every other table).
    rateLimit: {
      storage: "database",
    },
    // Must stay last in plugins so Server Actions / Route Handlers forward
    // Set-Cookie updates cleanly.
    plugins: [nextCookies()],
  });
}

export type MadarikAuth = ReturnType<typeof createAuthInstance>;

let cachedAuth: MadarikAuth | undefined;

/**
 * Lazily returns the singleton Better Auth instance (P1.2 / E1.3).
 *
 * Deferring env validation, Pool creation, and Better Auth setup until first
 * request-time access keeps Next.js build-time imports free of live env/DB
 * side effects while reusing one serverless-safe pool per warm instance (and
 * across HMR reloads in development).
 */
export function getAuth(): MadarikAuth {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}

/**
 * Lazy Better Auth proxy preserving the `{ auth }` module contract for
 * `toNextJsHandler(auth)` and `auth.api.getSession(...)` without running env
 * validation or instantiating `pg.Pool` at import time.
 */
export const auth: MadarikAuth = new Proxy({} as MadarikAuth, {
  get(_target, prop) {
    const instance = getAuth();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
  has(_target, prop) {
    return Reflect.has(getAuth(), prop);
  },
  ownKeys() {
    return Reflect.ownKeys(getAuth());
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(getAuth(), prop);
  },
});
