"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AwardIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Button } from "@/components/ui/button";
import type { LeaderboardGame } from "@/lib/api/leaderboards";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import {
  DEFAULT_HOME_LEADERBOARD_GAME,
  HOME_LEADERBOARD_TABS,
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

  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [selectedGame, setSelectedGame] = useState<LeaderboardGame>(
    DEFAULT_HOME_LEADERBOARD_GAME,
  );
  const activeTab =
    HOME_LEADERBOARD_TABS.find((tab) => tab.game === selectedGame) ??
    HOME_LEADERBOARD_TABS[0];

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const count = HOME_LEADERBOARD_TABS.length;
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextTab = HOME_LEADERBOARD_TABS[nextIndex];
    if (!nextTab) {
      return;
    }
    setSelectedGame(nextTab.game);
    tabRefs.current[nextIndex]?.focus();
  }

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
          أفضل النتائج في التحدّي السريع الأسبوعي، ونقاط الأسبوع، والترتيب التراكمي لنقاط
          الخبرة.
        </p>
      </div>

      {isDesktop !== true && (
        <div className="lg:hidden">
          <div
            role="tablist"
            aria-label="أقسام لوحة الصدارة"
            className="grid w-full grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-muted-foreground"
          >
            {HOME_LEADERBOARD_TABS.map((tab, index) => {
              const isActive = activeTab.game === tab.game;
              return (
                <button
                  key={tab.game}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${tab.game}`}
                  aria-selected={isActive}
                  aria-controls={`${baseId}-panel-${tab.game}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setSelectedGame(tab.game)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={cn(
                    "inline-flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium whitespace-nowrap select-none outline-none motion-safe:transition-[background-color,color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
                    isActive
                      ? "bg-background text-foreground shadow-sm"
                      : "text-foreground/70 [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground",
                  )}
                >
                  {tab.game === "speed_blitz" ? (
                    <ZapIcon className="size-3.5 text-primary" aria-hidden="true" />
                  ) : (
                    <AwardIcon className="size-3.5 text-primary" aria-hidden="true" />
                  )}
                  {tab.labelBidi ? <bdi>{tab.label}</bdi> : tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${baseId}-panel-${activeTab.game}`}
            aria-labelledby={`${baseId}-tab-${activeTab.game}`}
            className="mt-3"
          >
            <LeaderboardPanel
              game={activeTab.game}
              currentDisplayName={currentDisplayName}
              signedIn={signedIn}
              sessionPending={sessionPending}
              deferred={false}
              headingAs="h3"
              signInNext="/"
            />
          </div>
        </div>
      )}

      {isDesktop !== false && (
        <div className="hidden lg:flex lg:flex-col lg:gap-4">
          <div className="grid grid-cols-3 items-start gap-5">
            {HOME_LEADERBOARD_TABS.map((tab) => (
              <LeaderboardPanel
                key={tab.game}
                game={tab.game}
                currentDisplayName={currentDisplayName}
                signedIn={signedIn}
                sessionPending={sessionPending}
                deferred={
                  isDesktop !== true && tab.game !== DEFAULT_HOME_LEADERBOARD_GAME
                }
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
      )}
    </section>
  );
}
