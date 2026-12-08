import {
  HOME_ORGANIZATION_DESCRIPTION,
  HOME_SEO_DESCRIPTION,
  type GameFaqItem,
  type GameGuideDefinition,
} from "@/lib/seo/game-guides";

export type JsonLdNode = Record<string, unknown>;

export interface JsonLdGraph {
  readonly "@context": "https://schema.org";
  readonly "@graph": readonly JsonLdNode[];
}

function toAbsoluteUrl(pathOrUrl: string, siteUrl: string): string {
  return new URL(pathOrUrl, siteUrl).toString();
}

/**
 * Serializes JSON-LD safely for inline `<script type="application/ld+json">`
 * injection, escaping `<` as `\u003c` per Next.js XSS guidance.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Builds the root page's `Organization` + `WebSite` Schema.org `@graph`.
 * Omits `SearchAction` (retired by Google in Nov 2024).
 */
export function buildHomeJsonLd(siteUrl: string): JsonLdGraph {
  const origin = toAbsoluteUrl("/", siteUrl);
  const orgId = toAbsoluteUrl("/#organization", origin);
  const websiteId = toAbsoluteUrl("/#website", origin);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: "مدارك",
        url: origin,
        logo: toAbsoluteUrl("/icon.png", origin),
        description: HOME_ORGANIZATION_DESCRIPTION,
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: "مدارك",
        url: origin,
        inLanguage: "ar",
        description: HOME_SEO_DESCRIPTION,
        publisher: {
          "@id": orgId,
        },
      },
    ],
  };
}

function buildFaqSchemaNode(faqs: readonly GameFaqItem[]): JsonLdNode {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/**
 * Builds `VideoGame` + `BreadcrumbList` + `FAQPage` Schema.org `@graph`
 * synced directly with a game route's guide & visible FAQ items.
 */
export function buildGamePageJsonLd(input: {
  readonly siteUrl: string;
  readonly guide: GameGuideDefinition;
  readonly ogImagePath: string;
}): JsonLdGraph {
  const origin = toAbsoluteUrl("/", input.siteUrl);
  const pageUrl = toAbsoluteUrl(input.guide.path, origin);
  const orgId = toAbsoluteUrl("/#organization", origin);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoGame",
        "@id": `${pageUrl}#game`,
        name: input.guide.title,
        url: pageUrl,
        description: input.guide.metaDescription,
        inLanguage: "ar",
        genre: input.guide.genre,
        gamePlatform: ["Web", "Mobile Web"],
        playMode: "SinglePlayer",
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "SAR",
        },
        image: toAbsoluteUrl(input.ogImagePath, origin),
        publisher: {
          "@type": "Organization",
          "@id": orgId,
          name: "مدارك",
          url: origin,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "الرئيسية",
            item: origin,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.guide.title,
            item: pageUrl,
          },
        ],
      },
      buildFaqSchemaNode(input.guide.faqs),
    ],
  };
}

/**
 * Builds `VideoGame` + 3-level `BreadcrumbList` + `FAQPage` Schema.org
 * `@graph` for an individual indexable Logic Grid puzzle page (`/logic-grid/[id]`).
 */
export function buildLogicPuzzleJsonLd(input: {
  readonly siteUrl: string;
  readonly puzzleId: number;
  readonly title: string;
  readonly description: string;
  readonly ogImagePath: string;
  readonly faqs: readonly GameFaqItem[];
}): JsonLdGraph {
  const origin = toAbsoluteUrl("/", input.siteUrl);
  const logicRootUrl = toAbsoluteUrl("/logic-grid", origin);
  const pageUrl = toAbsoluteUrl(`/logic-grid/${input.puzzleId}`, origin);
  const orgId = toAbsoluteUrl("/#organization", origin);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoGame",
        "@id": `${pageUrl}#game`,
        name: input.title,
        url: pageUrl,
        description: input.description,
        inLanguage: "ar",
        genre: "ألغاز استنتاج منطقي",
        gamePlatform: ["Web", "Mobile Web"],
        playMode: "SinglePlayer",
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "SAR",
        },
        image: toAbsoluteUrl(input.ogImagePath, origin),
        publisher: {
          "@type": "Organization",
          "@id": orgId,
          name: "مدارك",
          url: origin,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "الرئيسية",
            item: origin,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "الألغاز المنطقية",
            item: logicRootUrl,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: input.title,
            item: pageUrl,
          },
        ],
      },
      buildFaqSchemaNode(input.faqs),
    ],
  };
}
