import type { MetadataRoute } from "next";

import type { LogicCatalogItem } from "@/lib/api/logic";
import { getCachedLogicBaseCatalog } from "@/lib/api/public-cache";
import { publicEnv } from "@/lib/env";

/**
 * Dynamic sitemap serving the 10 core public routes plus all approved Logic
 * Grid puzzle pages (`/logic-grid/[id]`). lastModified is omitted on `/daily`
 * so Riyadh midnight rollovers never pin to a stale deploy timestamp.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (path: string) =>
    new URL(path, publicEnv.NEXT_PUBLIC_SITE_URL).toString();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/daily"), changeFrequency: "daily", priority: 0.9 },
    { url: url("/speed-blitz"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/word-connections"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/matrix"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/sudoku"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/logic-grid"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/n-back"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/reverse-recall"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/roots"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/about"), changeFrequency: "monthly", priority: 0.5 },
  ];

  let logicCatalog: LogicCatalogItem[] = [];
  try {
    logicCatalog = await getCachedLogicBaseCatalog();
  } catch {
    logicCatalog = [];
  }

  const logicEntries: MetadataRoute.Sitemap = logicCatalog.map((item) => ({
    url: url(`/logic-grid/${item.id}`),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticEntries, ...logicEntries];
}
