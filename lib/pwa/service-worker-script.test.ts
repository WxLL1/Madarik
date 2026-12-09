import { describe, expect, it } from "vitest";

import {
  buildServiceWorkerScript,
  sanitizeServiceWorkerBuildId,
  SW_RUNTIME_CACHE_MAX_ENTRIES,
} from "./service-worker-script";

describe("service-worker script generator", () => {
  it("sanitizes build identifiers cleanly", () => {
    expect(sanitizeServiceWorkerBuildId("abc-123_XYZ")).toBe("abc-123_XYZ");
    expect(sanitizeServiceWorkerBuildId("  !@#  ")).toBe("v1");
  });

  it("versions cache names by build ID, precaches maskable icon and offline route, and bounds LRU cache", () => {
    const sw = buildServiceWorkerScript("build-20261208");

    expect(sw).toContain(
      'const PRECACHE_NAME = "madarik-pwa-precache-build-20261208";',
    );
    expect(sw).toContain('const CACHE_NAME = "madarik-pwa-build-20261208";');
    expect(sw).toContain(`const MAX_STATIC_ENTRIES = ${SW_RUNTIME_CACHE_MAX_ENTRIES};`);
    expect(sw).toContain('"/offline"');
    expect(sw).toContain('"/icons/icon-maskable-512x512.png"');
    expect(sw).toContain("extractOfflineStaticDependencies");
    expect(sw).toContain("trimStaticCache");
  });

  it("defers skipWaiting to explicit SKIP_WAITING messages rather than eager install", () => {
    const sw = buildServiceWorkerScript("build-99");
    const installSection = sw.slice(
      sw.indexOf('addEventListener("install"'),
      sw.indexOf('addEventListener("activate"'),
    );

    expect(installSection).not.toContain("skipWaiting");
    expect(sw).toContain('event.data.type === "SKIP_WAITING"');
  });

  it("guards background revalidation with waitUntil and keeps /api/* NetworkOnly with CSP-safe offline fallback", () => {
    const sw = buildServiceWorkerScript("build-99");

    expect(sw).toContain("event.waitUntil(networkPromise)");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain('dir="rtl"');
    expect(sw).toContain("#fbfaf6");
    expect(sw).toContain("prefers-color-scheme:dark");
    expect(sw).not.toContain("onclick=");
  });

  it("wires Arabic RTL push and same-origin notificationclick handlers", () => {
    const sw = buildServiceWorkerScript("build-push");

    expect(sw).toContain('addEventListener("push"');
    expect(sw).toContain('addEventListener("notificationclick"');
    expect(sw).toContain('dir: "rtl"');
    expect(sw).toContain('lang: "ar"');
    expect(sw).toContain("/icons/icon-192x192.png");
    expect(sw).toContain("candidate.origin === self.location.origin");
  });
});
