import type { Metadata } from "next";

import { publicEnv } from "@/lib/env";

/**
 * Open Graph fields shared by every page. Metadata objects shallow-merge
 * per segment, so a page that defines its own openGraph replaces the root's
 * wholesale — these helpers rebuild the shared part for each page instead
 * of relying on inheritance.
 *
 * The OG image lives in public/ rather than the app/opengraph-image file
 * convention: a convention file at the root is dropped from child pages the
 * moment they define openGraph, while this explicit entry keeps the image
 * (and its alt text, single-sourced here) on every page.
 */
export const OPEN_GRAPH_IMAGE_ALT =
  "مدارك: أربع بلاطات بألوان مستويات التحدّي الأربعة، مع شعار المنصة وجملة التعريف.";

export interface OpenGraphImageDescriptor {
  readonly url: string;
  readonly width?: number;
  readonly height?: number;
  readonly alt?: string;
}

function resolveAbsoluteUrl(urlOrPath: string): string {
  return new URL(urlOrPath, publicEnv.NEXT_PUBLIC_SITE_URL).toString();
}

const openGraphBase = {
  type: "website",
  siteName: "مدارك",
  locale: "ar_SA",
  images: [
    {
      url: resolveAbsoluteUrl("/opengraph-image.png"),
      width: 1200,
      height: 630,
      alt: OPEN_GRAPH_IMAGE_ALT,
    },
  ],
} satisfies Metadata["openGraph"];

/** The shared Open Graph fields plus one page's identity. */
export function pageOpenGraph(input: {
  title: string;
  description: string;
  url: string;
  image?: OpenGraphImageDescriptor;
}): Metadata["openGraph"] {
  const images = input.image
    ? [
        {
          url: resolveAbsoluteUrl(input.image.url),
          width: input.image.width ?? 1200,
          height: input.image.height ?? 630,
          alt: input.image.alt ?? OPEN_GRAPH_IMAGE_ALT,
        },
      ]
    : openGraphBase.images;

  return {
    ...openGraphBase,
    title: input.title,
    description: input.description,
    url: input.url,
    images,
  };
}
