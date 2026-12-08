import type { Metadata } from "next";
import { Suspense } from "react";

import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import {
  SpeedBlitzPrefetch,
  SpeedBlitzPrefetchFallback,
} from "@/components/speed-blitz/speed-blitz-prefetch";
import { SpeedBlitzScreen } from "@/components/speed-blitz/speed-blitz-screen";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.speed_blitz;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("speed_blitz", {
    alt: "بطاقة التحدّي السريع 90 ثانية في مدارك",
  }),
});

export default function SpeedBlitzPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=speed_blitz",
        })}
      />
      <Suspense fallback={<SpeedBlitzPrefetchFallback />}>
        <SpeedBlitzPrefetch>
          <SpeedBlitzScreen />
        </SpeedBlitzPrefetch>
      </Suspense>
      <GameGuideSection game="speed_blitz" />
    </>
  );
}
