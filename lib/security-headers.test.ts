import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../next.config";
import {
  buildContentSecurityPolicy,
  buildGlobalSecurityHeaders,
} from "./security-headers";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("security headers", () => {
  it("builds a strict CSP without unsafe-eval in production", () => {
    const csp = buildContentSecurityPolicy({
      isDev: false,
      includeUpgradeInsecureRequests: true,
    });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("img-src 'self' blob: data:");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("permits unsafe-eval only in development and omits upgrade-insecure-requests on local http", () => {
    const csp = buildContentSecurityPolicy({
      isDev: true,
      includeUpgradeInsecureRequests: false,
    });

    expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("includes HSTS, Permissions-Policy, COOP, and CSP in global security headers", () => {
    const headers = buildGlobalSecurityHeaders({
      isDev: false,
      includeUpgradeInsecureRequests: true,
    });
    const byKey = new Map(headers.map((entry) => [entry.key, entry.value]));

    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(byKey.get("Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
    expect(byKey.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(byKey.get("Cross-Origin-Opener-Policy")).toBe("same-origin-allow-popups");
    expect(byKey.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("wires security headers into next.config.ts while keeping /sw.js locked down", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://madarik.example");

    const rules = await nextConfig.headers?.();
    expect(rules).toBeDefined();

    const globalRule = rules?.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeDefined();
    const globalHeaders = new Map(
      globalRule!.headers.map((entry) => [entry.key, entry.value]),
    );
    expect(globalHeaders.get("Strict-Transport-Security")).toContain(
      "max-age=63072000",
    );
    expect(globalHeaders.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(globalHeaders.get("Cross-Origin-Opener-Policy")).toBe(
      "same-origin-allow-popups",
    );
    expect(globalHeaders.get("Content-Security-Policy")).not.toContain("'unsafe-eval'");

    const swRule = rules?.find((rule) => rule.source === "/sw.js");
    expect(swRule).toBeDefined();
    const swHeaders = new Map(swRule!.headers.map((entry) => [entry.key, entry.value]));
    expect(swHeaders.get("Content-Security-Policy")).toBe(
      "default-src 'self'; script-src 'self'",
    );
  });
});
