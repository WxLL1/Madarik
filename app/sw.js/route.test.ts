import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(async () => undefined),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

import { GET as getServiceWorker } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /sw.js", () => {
  it("returns versioned service worker JS with strict no-cache and CSP headers", async () => {
    const response = await getServiceWorker();

    expect(mocks.connection).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/javascript; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe(
      "no-cache, no-store, must-revalidate",
    );
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "default-src 'self'; script-src 'self'",
    );
    expect(response.headers.get("Service-Worker-Allowed")).toBe("/");

    const body = await response.text();
    expect(body).toContain("madarik-pwa-");
    expect(body).toContain("SKIP_WAITING");
  });
});
