import "server-only";

import { z } from "zod";

/**
 * Server secrets. Never import this module from a client component: the
 * `server-only` guard turns that into a build error rather than a leak.
 *
 * Validation is lazy so the app can build and run before Supabase is wired up
 * (M4); the first server route that needs a secret fails loudly if it is
 * missing or malformed.
 */
const serverSchema = z
  .object({
    SUPABASE_URL: z.url(),
    SUPABASE_ANON_KEY: z.string().min(20),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
    MADARIK_LAUNCH_DATE: z.iso.date(),
    // Better Auth connection (P1): the Supabase session-pooler URI for the
    // auth tables. Transaction-mode pooling disables prepared statements, so
    // the URI must be the session pooler (PRD §8).
    AUTH_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    BETTER_AUTH_SECRET: z.string().min(32),
    // Dedicated game-signing / daily-PRNG secret (E1.5); falls back to
    // BETTER_AUTH_SECRET during rollout when unset or empty.
    MADARIK_GAME_SIGNING_SECRET: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(32).optional(),
    ),
    // Optional social providers (P1). Empty strings count as absent.
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    // Optional Web Push (E9.3) + hourly reminder Vercel Cron secret.
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(40).optional(),
    ),
    VAPID_PRIVATE_KEY: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(30).optional(),
    ),
    VAPID_SUBJECT: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(6).optional(),
    ),
    CRON_SECRET: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(16).optional(),
    ),
  })
  .superRefine((env, ctx) => {
    // A provider is enabled only when both of its credentials exist, so a
    // half-configured pair must fail validation instead of silently
    // disabling the provider (PRD founder decision, 2026-11-26).
    const providerPairs = [
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
    ] as const;

    for (const [idKey, secretKey] of providerPairs) {
      const hasId = Boolean(env[idKey]);
      const hasSecret = Boolean(env[secretKey]);

      if (hasId !== hasSecret) {
        ctx.addIssue({
          code: "custom",
          path: [hasId ? secretKey : idKey],
          message:
            "مزوّد الدخول يُفعَّل فقط بوجود المفتاحين معًا. عيّنهما معًا أو احذفهما معًا.",
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

export type SocialProviderCredentials = {
  clientId: string;
  clientSecret: string;
};

export type SocialProvidersConfig = {
  google?: SocialProviderCredentials;
  github?: SocialProviderCredentials;
};

/**
 * Resolves the enabled social providers from validated env values. A provider
 * is enabled only when both of its credentials exist; the schema enforces the
 * all-or-nothing pairs, so this is a straightforward presence check.
 */
export function resolveSocialProviders(
  env: Pick<
    ServerEnv,
    | "GOOGLE_CLIENT_ID"
    | "GOOGLE_CLIENT_SECRET"
    | "GITHUB_CLIENT_ID"
    | "GITHUB_CLIENT_SECRET"
  >,
): SocialProvidersConfig {
  const providers: SocialProvidersConfig = {};

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }

  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    providers.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    };
  }

  return providers;
}

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (cached) {
    return cached;
  }

  const parsed = serverSchema.safeParse(process.env);

  if (!parsed.success) {
    throw new Error(
      `متغيرات بيئة الخادم غير صالحة. راجع .env.example:\n${z.prettifyError(parsed.error)}`,
    );
  }

  cached = parsed.data;
  return cached;
}
