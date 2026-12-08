import type { MetadataRoute } from "next";

import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";

/** Exact sRGB equivalents of Madarik's moon-sand light & night-sky dark tokens. */
export const MADARIK_THEME_COLOR_LIGHT = "#fbfaf6";
export const MADARIK_THEME_COLOR_DARK = "#151822";

export function getMadarikManifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "مدارك",
    short_name: "مدارك",
    description: MADARIK_DISCLAIMER,
    dir: "rtl",
    lang: "ar",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: MADARIK_THEME_COLOR_LIGHT,
    theme_color: MADARIK_THEME_COLOR_LIGHT,
    categories: ["games", "puzzle", "entertainment"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "لغز اليوم",
        short_name: "لغز اليوم",
        url: "/daily",
        icons: [
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
      {
        name: "التحدّي السريع",
        short_name: "السريع",
        url: "/speed-blitz",
        icons: [
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
      {
        name: "سودوكو",
        short_name: "سودوكو",
        url: "/sudoku",
        icons: [
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
    ],
  };
}
