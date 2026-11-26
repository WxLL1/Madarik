import { z } from "zod";

/**
 * Public environment: safe to reach the browser, so it is validated eagerly and
 * a bad value fails the build instead of shipping a broken page.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
});

const rawPublic = {
  NEXT_PUBLIC_SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3000"),
};

const parsedPublic = publicSchema.safeParse(rawPublic);

if (!parsedPublic.success) {
  throw new Error(
    `متغيرات البيئة العامة غير صالحة. راجع .env.example:\n${z.prettifyError(parsedPublic.error)}`,
  );
}

export const publicEnv = parsedPublic.data;
