/**
 * Public environment: safe to reach the browser, validated without Zod so
 * client routes avoid bundling the schema library solely for `NEXT_PUBLIC_SITE_URL`.
 */
function parsePublicSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return raw;
    }
  } catch {
    // Throw a consistent Arabic configuration error below.
  }

  throw new Error(
    "متغيرات البيئة العامة غير صالحة. راجع .env.example:\nNEXT_PUBLIC_SITE_URL: عنوان غير صالح",
  );
}

export const publicEnv = {
  NEXT_PUBLIC_SITE_URL: parsePublicSiteUrl(),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY:
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null,
};
