import type { Metadata } from "next";
import { Suspense } from "react";

import { GameCardsGrid } from "@/components/home/game-cards-grid";
import { HomeLeaderboardSection } from "@/components/home/home-leaderboard-section";
import {
  HomeDailyPrefetch,
  HomeLeaderboardPrefetch,
  HomeLeaderboardsFallback,
  HomeMePrefetch,
  ProfileStreakStripFallback,
  TodayPuzzleCardFallback,
} from "@/components/home/home-prefetch";
import { ProfileStreakStrip } from "@/components/home/profile-streak-strip";
import { SpeedBlitzSpotlightCard } from "@/components/home/speed-blitz-spotlight-card";
import { MadarikMark } from "@/components/madarik-mark";
import { ImportOffer } from "@/components/progress-import/import-offer";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import { JsonLd } from "@/components/seo/json-ld";
import { TodayPuzzleCard } from "@/components/today-puzzle-card";
import { publicEnv } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";
import { HOME_SEO_DESCRIPTION, HOME_SEO_TITLE } from "@/lib/seo/game-guides";
import { buildHomeJsonLd } from "@/lib/seo/json-ld";

/** Pinned home hero (PRD §2, §5.18) — verified by the copy audit test. */
export const PINNED_HOME_HERO = "تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى";

export const metadata: Metadata = buildPageMetadata({
  title: { absolute: HOME_SEO_TITLE },
  description: HOME_SEO_DESCRIPTION,
  path: "/",
  ogTitle: HOME_SEO_TITLE,
  ogDescription: HOME_SEO_DESCRIPTION,
});

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-7 px-4 py-6 sm:gap-10 sm:py-10 lg:py-12">
      <JsonLd data={buildHomeJsonLd(publicEnv.NEXT_PUBLIC_SITE_URL)} />
      <section
        aria-label="التعريف بالمنصّة"
        className="flex flex-col items-start gap-3 sm:gap-4"
      >
        <MadarikMark className="size-10 sm:size-12" />
        <h1 className="text-3xl font-bold leading-snug sm:text-5xl">مدارك</h1>
        <p className="max-w-prose text-base leading-relaxed text-muted-foreground sm:text-lg">
          {PINNED_HOME_HERO}
        </p>
      </section>

      <section aria-label="التحديات المميّزة" className="flex flex-col gap-4">
        <ImportOffer />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch lg:gap-6">
          <Suspense fallback={<TodayPuzzleCardFallback />}>
            <HomeDailyPrefetch>
              <TodayPuzzleCard />
            </HomeDailyPrefetch>
          </Suspense>
          <SpeedBlitzSpotlightCard />
        </div>
      </section>

      <Suspense fallback={<ProfileStreakStripFallback />}>
        <HomeMePrefetch>
          <ProfileStreakStrip />
        </HomeMePrefetch>
      </Suspense>

      <section
        id="brain-challenges"
        aria-labelledby="brain-challenge-heading"
        className="flex flex-col gap-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="brain-challenge-heading" className="text-2xl font-bold leading-snug">
            تحديات الدماغ
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            ست ألعاب قصيرة متاحة دائمًا في اللغة والذاكرة والمنطق.
          </p>
        </div>
        <GameCardsGrid />
      </section>

      <Suspense fallback={<HomeLeaderboardsFallback />}>
        <HomeLeaderboardPrefetch>
          <HomeLeaderboardSection />
        </HomeLeaderboardPrefetch>
      </Suspense>

      <PwaInstallBanner />
    </div>
  );
}
