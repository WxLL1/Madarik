import type { Metadata } from "next";
import { Suspense } from "react";

import { LogicCatalogLinks } from "@/components/logic-grid/logic-catalog-links";
import {
  LogicPrefetch,
  LogicPrefetchFallback,
} from "@/components/logic-grid/logic-prefetch";
import { LogicScreen } from "@/components/logic-grid/logic-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.logic_grid;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("logic_grid", {
    alt: "بطاقة الألغاز المنطقية بالعربية الفصحى في مدارك",
  }),
});

export default function LogicGridPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=logic_grid",
        })}
      />
      <Suspense fallback={<LogicPrefetchFallback />}>
        <LogicPrefetch>
          <LogicScreen />
        </LogicPrefetch>
      </Suspense>
      <GameGuideSection game="logic_grid">
        <Suspense fallback={null}>
          <LogicCatalogLinks />
        </Suspense>
      </GameGuideSection>
    </>
  );
}
