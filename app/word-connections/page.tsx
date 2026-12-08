import type { Metadata } from "next";
import { Suspense } from "react";

import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import {
  WordConnectionsPrefetch,
  WordConnectionsPrefetchFallback,
} from "@/components/word-connections/word-connections-prefetch";
import { WordConnectionsScreen } from "@/components/word-connections/word-connections-screen";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.word_connections;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("word_connections", {
    alt: "بطاقة الربط اللغوي في مدارك: 16 كلمة في 4 مجموعات",
  }),
});

export default function WordConnectionsPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=word_connections",
        })}
      />
      <Suspense fallback={<WordConnectionsPrefetchFallback />}>
        <WordConnectionsPrefetch>
          <WordConnectionsScreen />
        </WordConnectionsPrefetch>
      </Suspense>
      <GameGuideSection game="word_connections" />
    </>
  );
}
