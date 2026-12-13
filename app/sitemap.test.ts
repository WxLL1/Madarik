import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCachedLogicBaseCatalog: vi.fn(),
}));

vi.mock("@/lib/api/public-cache", () => ({
  getCachedLogicBaseCatalog: mocks.getCachedLogicBaseCatalog,
}));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("app/sitemap.ts", () => {
  it("lists all 11 core public routes plus approved /logic-grid/[id] entries", async () => {
    mocks.getCachedLogicBaseCatalog.mockResolvedValue(
      Array.from({ length: 60 }, (_, idx) => ({
        id: idx + 1,
        size: idx % 2 === 0 ? 3 : 4,
        title: `لغز ${idx + 1}`,
        solved: false,
      })),
    );

    const entries = await sitemap();
    expect(entries).toHaveLength(71);
    expect(entries.some((entry) => entry.url.endsWith("/daily"))).toBe(true);
    expect(entries.some((entry) => entry.url.endsWith("/roots"))).toBe(true);
    expect(entries.some((entry) => entry.url.endsWith("/logic-grid/1"))).toBe(true);
    expect(entries.some((entry) => entry.url.endsWith("/logic-grid/60"))).toBe(true);
    expect(
      entries.find((entry) => entry.url.endsWith("/daily"))?.lastModified,
    ).toBeUndefined();
  });

  it("falls back cleanly to the 11 core public routes if catalog lookup fails", async () => {
    mocks.getCachedLogicBaseCatalog.mockRejectedValue(new Error("db offline"));

    const entries = await sitemap();
    expect(entries).toHaveLength(11);
  });
});

describe("app/robots.ts", () => {
  it("allows /api/og while disallowing /api/, auth, profile, and offline routes", () => {
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;

    expect(rule?.allow).toEqual(["/", "/api/og"]);
    expect(rule?.disallow).toEqual([
      "/api/",
      "/signin",
      "/signup",
      "/complete-profile",
      "/profile",
      "/offline",
    ]);
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
