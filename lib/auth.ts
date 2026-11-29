import "server-only";

import { betterAuth } from "better-auth";
import { PostgresDialect } from "kysely";
import { Pool } from "pg";

import { publicEnv } from "@/lib/env";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";

const env = getServerEnv();

/**
 * Better Auth server instance (P1.2).
 *
 * The auth connection is the project's own Postgres through the Supabase
 * session pooler (`AUTH_DATABASE_URL`, PRD §8): transaction-mode pooling
 * disables prepared statements, so the URI must point at the session pooler.
 * Values are passed explicitly from the validated env so a bad secret or site
 * URL fails loudly with the Arabic env error at import time instead of a
 * deeper auth-framework message at request time.
 */
export const auth = betterAuth({
  baseURL: publicEnv.NEXT_PUBLIC_SITE_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: {
    dialect: new PostgresDialect({
      pool: new Pool({ connectionString: env.AUTH_DATABASE_URL }),
    }),
    type: "postgres",
  },
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: resolveSocialProviders(env),
  trustedOrigins: [publicEnv.NEXT_PUBLIC_SITE_URL],
  // Database-backed so the counters survive serverless instance recycling
  // (the `rateLimit` table is deny-by-default like every other table).
  rateLimit: {
    storage: "database",
    customRules: {
      // Credential endpoints get a stricter budget than the global default.
      "/api/auth/sign-in/email": { window: 60, max: 5 },
      "/api/auth/sign-up/email": { window: 60, max: 5 },
    },
  },
});
