import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";

/**
 * Public routes for search indexing. lastModified is deliberately omitted so
 * /daily is not pinned to a static deploy timestamp across Riyadh rollovers.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) =>
    new URL(path, publicEnv.NEXT_PUBLIC_SITE_URL).toString();

  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/daily"), changeFrequency: "daily", priority: 0.9 },
    { url: url("/speed-blitz"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/word-connections"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/matrix"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/sudoku"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/logic-grid"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/n-back"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/reverse-recall"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/about"), changeFrequency: "monthly", priority: 0.5 },
  ];
}
