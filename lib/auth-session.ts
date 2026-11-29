import "server-only";

import { headers } from "next/headers";
import { z } from "zod";

import { auth } from "@/lib/auth";

/**
 * Server-side session access for user-data routes (P1.4).
 *
 * Every route that touches user data must verify the session through this
 * module before touching the database (PRD §5.6): the session cookie is read
 * via `next/headers` and validated by Better Auth against the database, never
 * trusted from the client.
 */

const sessionUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  image: z.string().nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const sessionSchema = z.object({
  session: z.object({
    id: z.string().min(1),
    userId: z.string().min(1),
    token: z.string().min(1),
    expiresAt: z.coerce.date(),
    ipAddress: z.string().nullable().optional(),
    userAgent: z.string().nullable().optional(),
  }),
  user: sessionUserSchema,
});

export type MadarikSession = z.infer<typeof sessionSchema>;

/**
 * The authenticated session for the current request, or `null` for guests.
 * The Better Auth response is Zod-validated: an unexpected shape fails
 * loudly instead of flowing into route logic.
 */
export async function getSession(): Promise<MadarikSession | null> {
  const result = await auth.api.getSession({ headers: await headers() });

  if (result === null) {
    return null;
  }

  const parsed = sessionSchema.safeParse(result);

  if (!parsed.success) {
    throw new Error(
      `شكل جلسة غير متوقع من Better Auth:\n${z.prettifyError(parsed.error)}`,
    );
  }

  return parsed.data;
}

/** The error thrown when a user-data route is called without a session. */
export class UnauthorizedError extends Error {
  constructor() {
    super("الوصول مرفوض: هذه العملية تتطلب تسجيل الدخول.");
    this.name = "UnauthorizedError";
  }
}

/**
 * Guards a user-data route: returns the validated session or throws
 * `UnauthorizedError`, which route handlers convert into a 401 response.
 */
export async function requireUser(): Promise<MadarikSession> {
  const session = await getSession();

  if (session === null) {
    throw new UnauthorizedError();
  }

  return session;
}
