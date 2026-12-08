const AUTH_LOOP_PREFIXES = [
  "/signin",
  "/signup",
  "/complete-profile",
  "/offline",
] as const;

/**
 * Resolves a `?next=` value from the query string into an internal path, or
 * the fallback. Rejects protocol-relative URLs (`//host`), backslashes
 * (browsers read `/\host` as `//host`), and control characters — the classic
 * open-redirect escapes.
 */
export function resolveSafeRedirect(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f]/.test(value)
  ) {
    return fallback;
  }

  return value;
}

/**
 * Builds an auth link (`signin` or `signup`) carrying `?next=<currentPath>` so
 * players return to the exact game or page after OAuth, while omitting `?next=`
 * on auth/offline pages to avoid redirect loops. Kept dependency-free so global
 * header components never bundle Zod.
 */
export function buildAuthHref(
  basePath: "/signin" | "/signup",
  pathname: string | null | undefined,
): string {
  if (!pathname) {
    return basePath;
  }

  const normalized = resolveSafeRedirect(pathname, "");
  if (!normalized) {
    return basePath;
  }

  for (const prefix of AUTH_LOOP_PREFIXES) {
    if (
      normalized === prefix ||
      normalized.startsWith(`${prefix}/`) ||
      normalized.startsWith(`${prefix}?`)
    ) {
      return basePath;
    }
  }

  const encoded = /^\/[A-Za-z0-9/_-]*$/.test(normalized)
    ? normalized
    : encodeURIComponent(normalized);

  return `${basePath}?next=${encoded}`;
}
