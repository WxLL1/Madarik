import type { Metadata } from "next";
import { Suspense } from "react";

import {
  DailyPrefetch,
  DailyPrefetchFallback,
} from "@/components/daily/daily-prefetch";
import { DailyScreen } from "@/components/daily/daily-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.daily;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("daily", {
    alt: "بطاقة لغز اليوم في مدارك: 6 مراحل متوازنة الصعوبة يوميًا",
  }),
});

export default function DailyPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=daily",
        })}
      />
      <Suspense fallback={<DailyPrefetchFallback />}>
        <DailyPrefetch>
          <DailyScreen />
        </DailyPrefetch>
      </Suspense>
      <GameGuideSection game="daily" />
    </>
  );
}
