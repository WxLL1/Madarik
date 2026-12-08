import { Suspense } from "react";
import type { Metadata } from "next";

import {
  NBackPrefetch,
  NBackPrefetchFallback,
} from "@/components/n-back/nback-prefetch";
import { NBackScreen } from "@/components/n-back/nback-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.n_back;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("n_back", {
    alt: "بطاقة تحدّي N-Back بالعربية في مدارك",
  }),
});

export default function NBackPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=n_back",
        })}
      />
      <Suspense fallback={<NBackPrefetchFallback />}>
        <NBackPrefetch>
          <NBackScreen />
        </NBackPrefetch>
      </Suspense>
      <GameGuideSection game="n_back" />
    </>
  );
}
