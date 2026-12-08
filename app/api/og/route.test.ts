import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  getCachedLogicBaseCatalog: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/api/public-cache", () => ({
  getCachedLogicBaseCatalog: mocks.getCachedLogicBaseCatalog,
}));

import { GET } from "@/app/api/og/route";

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
  vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-11-23");
  mocks.connection.mockResolvedValue(undefined);
  mocks.getCachedLogicBaseCatalog.mockResolvedValue([
    { id: 12, size: 3, title: "رحلات العطلة", solved: false },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("GET /api/og", () => {
  it("renders a dynamic PNG for /daily with Riyadh-midnight cache headers", async () => {
    const response = await GET(
      new Request("http://localhost/api/og?game=daily", {
        headers: { "x-forwarded-for": "198.51.100.10" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/png");
    expect(response.headers.get("cache-control")).toContain("public, max-age=");

    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    expect(bytes.byteLength).toBeGreaterThan(5_000);
  });

  it("renders a dynamic PNG for specific /logic-grid/[id] entries", async () => {
    const response = await GET(
      new Request("http://localhost/api/og?game=logic_grid&id=12", {
        headers: { "x-forwarded-for": "198.51.100.11" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/png");
    expect(response.headers.get("cache-control")).toContain("max-age=86400");
    expect(mocks.getCachedLogicBaseCatalog).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed game or id parameters with 400", async () => {
    const response = await GET(
      new Request("http://localhost/api/og?game=invalid", {
        headers: { "x-forwarded-for": "198.51.100.12" },
      }),
    );

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
