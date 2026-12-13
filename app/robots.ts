import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";

/**
 * robots.txt for crawlers. Public game surfaces and the reading pages are
 * indexable alongside /api/og social cards; auth, private, offline, and API
 * endpoints are disallowed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/og"],
      disallow: [
        "/api/",
        "/signin",
        "/signup",
        "/complete-profile",
        "/profile",
        "/offline",
      ],
    },
    sitemap: new URL("/sitemap.xml", publicEnv.NEXT_PUBLIC_SITE_URL).toString(),
  };
}
