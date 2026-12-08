import { Suspense } from "react";
import type { Metadata } from "next";

import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import {
  SudokuPrefetch,
  SudokuPrefetchFallback,
} from "@/components/sudoku/sudoku-prefetch";
import { SudokuScreen } from "@/components/sudoku/sudoku-screen";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.sudoku;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("sudoku", {
    alt: "بطاقة سودوكو بالعربية الفصحى في مدارك",
  }),
});

export default function SudokuPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=sudoku",
        })}
      />
      <Suspense fallback={<SudokuPrefetchFallback />}>
        <SudokuPrefetch>
          <SudokuScreen />
        </SudokuPrefetch>
      </Suspense>
      <GameGuideSection game="sudoku" />
    </>
  );
}
