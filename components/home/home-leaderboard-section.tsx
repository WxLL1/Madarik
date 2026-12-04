"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AwardIcon, ZapIcon } from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LeaderboardGame } from "@/lib/api/leaderboards";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import {
  DEFAULT_HOME_LEADERBOARD_GAME,
  HOME_LEADERBOARD_TABS,
  resolveHomeLeaderboardGame,
} from "@/lib/leaderboards/game-leaderboard";

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

function subscribeDesktopViewport(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getDesktopViewportSnapshot(): boolean | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

const getDesktopViewportServerSnapshot = (): boolean | null => null;

/**
 * Home leaderboard section restricted strictly to Weekend Speed Blitz (weekly)
 * and cumulative XP rankings, backed by live database queries.
 */
export function HomeLeaderboardSection() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = signedIn
    ? (me.data?.profile.displayName ?? user?.name ?? null)
    : null;
  const isDesktop = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    getDesktopViewportServerSnapshot,
  );

  const [selectedGame, setSelectedGame] = useState<LeaderboardGame>(
    DEFAULT_HOME_LEADERBOARD_GAME,
  );

  return (
    <section
      aria-labelledby="home-leaderboards-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id="home-leaderboards-heading" className="text-2xl font-bold leading-snug">
          لوحة الصدارة
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          أفضل النتائج في التحدّي السريع الأسبوعي وأعلى اللاعبين في نقاط الخبرة.
        </p>
      </div>

      <div className="lg:hidden">
        <Tabs
          dir="rtl"
          value={selectedGame}
          onValueChange={(nextValue) =>
            setSelectedGame(resolveHomeLeaderboardGame(nextValue))
          }
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1">
            {HOME_LEADERBOARD_TABS.map((tab) => (
              <TabsTrigger
                key={tab.game}
                value={tab.game}
                className="min-h-11 gap-1.5 px-2.5 text-xs sm:text-sm"
              >
                {tab.game === "speed_blitz" ? (
                  <ZapIcon className="size-3.5 text-primary" aria-hidden="true" />
                ) : (
                  <AwardIcon className="size-3.5 text-primary" aria-hidden="true" />
                )}
                {tab.labelBidi ? <bdi>{tab.label}</bdi> : tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {HOME_LEADERBOARD_TABS.map((tab) => {
            const isActive = selectedGame === tab.game;
            return (
              <TabsContent key={tab.game} value={tab.game} className="mt-3">
                <LeaderboardPanel
                  game={tab.game}
                  currentDisplayName={currentDisplayName}
                  signedIn={signedIn}
                  sessionPending={sessionPending}
                  deferred={!isActive}
                  headingAs="h3"
                  signInNext="/"
                />
              </TabsContent>
            );
          })}
        </Tabs>
      </div>

      <div className="hidden lg:flex lg:flex-col lg:gap-4">
        <div className="grid grid-cols-2 items-start gap-6">
          {HOME_LEADERBOARD_TABS.map((tab) => (
            <LeaderboardPanel
              key={tab.game}
              game={tab.game}
              currentDisplayName={currentDisplayName}
              signedIn={signedIn}
              sessionPending={sessionPending}
              deferred={tab.game === "xp" && isDesktop === false}
              showGuestPrompt={false}
              headingAs="h3"
              signInNext="/"
            />
          ))}
        </div>
        {!sessionPending && !signedIn && (
          <div className="flex items-center justify-between gap-4 rounded-xl border bg-card px-4 py-3">
            <GuestSavePrompt />
            <Button asChild variant="outline" size="lg" className="h-11 shrink-0">
              <Link href="/signin?next=/" prefetch={false}>
                تسجيل الدخول
              </Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
