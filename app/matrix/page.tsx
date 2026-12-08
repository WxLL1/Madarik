import type { Metadata } from "next";

import { MatrixScreen } from "@/components/matrix/matrix-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildGamePageJsonLd } from "@/lib/seo/json-ld";

const GUIDE = GAME_GUIDES.matrix;

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE.title,
  description: GUIDE.metaDescription,
  path: GUIDE.path,
  ogTitle: GUIDE.metaTitle,
  ogImage: buildGameOgImage("matrix", {
    alt: "بطاقة ذاكرة المصفوفة في مدارك",
  }),
});

export default function MatrixPage() {
  return (
    <>
      <JsonLd
        data={buildGamePageJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          guide: GUIDE,
          ogImagePath: "/api/og?game=matrix",
        })}
      />
      <MatrixScreen />
      <GameGuideSection game="matrix" />
    </>
  );
}
