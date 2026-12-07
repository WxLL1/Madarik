/**
 * HTTP security headers shared with `next.config.ts`.
 * Kept free of Next/Node server-only imports so `next.config.ts` and Vitest
 * can evaluate and verify the exact policy directly.
 */

export interface SecurityHeaderEntry {
  readonly key: string;
  readonly value: string;
}

export interface ContentSecurityPolicyOptions {
  readonly isDev?: boolean;
  readonly includeUpgradeInsecureRequests?: boolean;
}

/**
 * Builds Madarik's Content-Security-Policy directive string.
 * Scoped to `'self'`, Next.js inline runtime scripts/styles (`cacheComponents`
 * precludes per-request nonces), self-hosted `next/font/google` assets, and
 * `blob:` workers used by `canvas-confetti`.
 */
export function buildContentSecurityPolicy(
  options: ContentSecurityPolicyOptions = {},
): string {
  const isDev = options.isDev ?? process.env.NODE_ENV === "development";
  const includeUpgradeInsecureRequests =
    options.includeUpgradeInsecureRequests ??
    (process.env.VERCEL === "1" ||
      process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") === true);

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(includeUpgradeInsecureRequests ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

/** Global response headers applied to every route (`/(.*)`). */
export function buildGlobalSecurityHeaders(
  options: ContentSecurityPolicyOptions = {},
): SecurityHeaderEntry[] {
  return [
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    {
      key: "Cross-Origin-Opener-Policy",
      value: "same-origin-allow-popups",
    },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
  ];
}
