import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";

/**
 * The four public pages. lastModified is deliberately omitted: these are
 * statically prerendered pages whose content does not change per deploy, and
 * a build-time date would understate /daily, which serves a fresh puzzle
 * every Riyadh day without a redeploy.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) =>
    new URL(path, publicEnv.NEXT_PUBLIC_SITE_URL).toString();

  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/daily"), changeFrequency: "daily", priority: 0.9 },
    { url: url("/matrix"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/about"), changeFrequency: "monthly", priority: 0.5 },
  ];
}
