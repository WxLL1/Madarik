import { describe, expect, it } from "vitest";

import { buildGameOgImage, buildPageMetadata, NOINDEX_ROBOTS } from "@/lib/seo";

describe("lib/seo", () => {
  it("sets self-referencing canonical and ar_SA Open Graph locale", () => {
    const metadata = buildPageMetadata({
      title: "سودوكو",
      description: "وصف اختباري للعبة سودوكو.",
      path: "/sudoku",
      ogImage: buildGameOgImage("sudoku"),
    });

    expect(metadata.alternates).toEqual({ canonical: "/sudoku" });
    expect(metadata.openGraph).toMatchObject({
      locale: "ar_SA",
      title: "سودوكو",
      description: "وصف اختباري للعبة سودوكو.",
      url: "/sudoku",
    });
    const images = metadata.openGraph?.images;
    expect(Array.isArray(images)).toBe(true);
    expect((images as Array<{ url: string }>)[0]?.url).toContain("/api/og?game=sudoku");
  });

  it("exposes explicit noindex/nofollow robots directive", () => {
    expect(NOINDEX_ROBOTS).toEqual({ index: false, follow: false });
  });
});
