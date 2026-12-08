import type { Metadata } from "next";

import { ReverseRecallScreen } from "@/components/reverse-recall/reverse-recall-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.reverse_recall;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("reverse_recall", {
    alt: "بطاقة تحدّي الاستدعاء العكسي في مدارك",
  }),
});

export default function ReverseRecallPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=reverse_recall",
        })}
      />
      <ReverseRecallScreen />
      <GameGuideSection game="reverse_recall" />
    </>
  );
}
