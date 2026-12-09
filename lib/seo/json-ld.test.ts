import { describe, expect, it } from "vitest";

import { GAME_GUIDE_LIST, GAME_GUIDES } from "@/lib/seo/game-guides";
import {
  buildGamePageJsonLd,
  buildHomeJsonLd,
  buildLogicPuzzleJsonLd,
  serializeJsonLd,
} from "@/lib/seo/json-ld";

const SITE_URL = "https://madarik.example";

describe("Schema.org JSON-LD builders", () => {
  it("escapes < characters to prevent inline script tag termination", () => {
    const serialized = serializeJsonLd({
      name: "لغز </script><script>alert(1)</script>",
    });
    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
    expect(JSON.parse(serialized)).toEqual({
      name: "لغز </script><script>alert(1)</script>",
    });
  });

  it("builds valid Organization and WebSite graph for the home page", () => {
    const graph = buildHomeJsonLd(SITE_URL);
    expect(graph["@context"]).toBe("https://schema.org");
    expect(graph["@graph"]).toHaveLength(2);

    const org = graph["@graph"].find((node) => node["@type"] === "Organization");
    const website = graph["@graph"].find((node) => node["@type"] === "WebSite");

    expect(org).toMatchObject({
      "@type": "Organization",
      name: "مدارك",
      url: "https://madarik.example/",
      logo: "https://madarik.example/icon.png",
    });
    expect(website).toMatchObject({
      "@type": "WebSite",
      name: "مدارك",
      url: "https://madarik.example/",
      inLanguage: "ar",
    });
    expect(JSON.stringify(website)).not.toContain("SearchAction");
  });

  it("builds VideoGame, BreadcrumbList, and synced FAQPage for all 9 games", () => {
    expect(GAME_GUIDE_LIST).toHaveLength(9);

    for (const guide of GAME_GUIDE_LIST) {
      const ogSlug = guide.key === "daily" ? "daily" : guide.key;
      const graph = buildGamePageJsonLd({
        siteUrl: SITE_URL,
        guide,
        ogImagePath: `/api/og?game=${ogSlug}`,
      });

      const videoGame = graph["@graph"].find((node) => node["@type"] === "VideoGame");
      const breadcrumbs = graph["@graph"].find(
        (node) => node["@type"] === "BreadcrumbList",
      );
      const faqPage = graph["@graph"].find((node) => node["@type"] === "FAQPage");

      expect(videoGame).toMatchObject({
        "@type": "VideoGame",
        name: guide.title,
        url: `https://madarik.example${guide.path}`,
        inLanguage: "ar",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "SAR" },
      });

      expect(breadcrumbs).toMatchObject({
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية" },
          { "@type": "ListItem", position: 2, name: guide.title },
        ],
      });

      expect(faqPage).toMatchObject({
        "@type": "FAQPage",
        mainEntity: guide.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      });
    }
  });

  it("builds a 3-level BreadcrumbList and VideoGame graph for individual Logic Grid pages", () => {
    const graph = buildLogicPuzzleJsonLd({
      siteUrl: SITE_URL,
      puzzleId: 42,
      title: "رحلات العطلة",
      description: "لغز منطقي 3×3: رحلات العطلة.",
      ogImagePath: "/api/og?game=logic_grid&id=42",
      faqs: GAME_GUIDES.logic_grid.faqs,
    });

    const breadcrumbs = graph["@graph"].find(
      (node) => node["@type"] === "BreadcrumbList",
    ) as { itemListElement: Array<Record<string, unknown>> };

    expect(breadcrumbs.itemListElement).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        name: "الرئيسية",
        item: "https://madarik.example/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "الألغاز المنطقية",
        item: "https://madarik.example/logic-grid",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "رحلات العطلة",
        item: "https://madarik.example/logic-grid/42",
      },
    ]);
  });
});
