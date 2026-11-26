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
const serverSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  MADARIK_LAUNCH_DATE: z.iso.date(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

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
