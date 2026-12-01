"use client";

import { useState } from "react";
import { ZapIcon } from "lucide-react";

import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LeaderboardGame } from "@/lib/api/leaderboards";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import {
  DEFAULT_HOME_LEADERBOARD_GAME,
  HOME_LEADERBOARD_TABS,
  resolveHomeLeaderboardGame,
} from "@/lib/leaderboards/game-leaderboard";

/**
 * Brain Challenge Leaderboard section on the home page (PRD §5.11, §5.17):
 * defaults to the Weekend Speed Blitz weekly board and offers RTL tabs for
 * every fixed-condition leaderboard game/category, backed strictly by live
 * database queries. Guests see the board with the pinned sign-in prompt.
 */
export function HomeLeaderboardSection() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = signedIn
    ? (me.data?.profile.displayName ?? user?.name ?? null)
    : null;

  const [selectedGame, setSelectedGame] = useState<LeaderboardGame>(
    DEFAULT_HOME_LEADERBOARD_GAME,
  );

  return (
    <section
      aria-labelledby="home-leaderboards-heading"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h3
          id="home-leaderboards-heading"
          className="text-xl font-semibold leading-snug"
        >
          لوحة الصدارة
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          أفضل النتائج المسجّلة في التحدّي السريع الأسبوعي وبقيّة الألعاب.
        </p>
      </div>

      <Tabs
        dir="rtl"
        value={selectedGame}
        onValueChange={(nextValue) =>
          setSelectedGame(resolveHomeLeaderboardGame(nextValue))
        }
      >
        <TabsList
          aria-label="ألعاب لوحة الصدارة"
          className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3"
        >
          {HOME_LEADERBOARD_TABS.map((tab) => (
            <TabsTrigger
              key={tab.game}
              value={tab.game}
              className="min-w-0 whitespace-normal px-2.5 text-center leading-snug"
            >
              {tab.game === "speed_blitz" ? (
                <ZapIcon aria-hidden="true" data-icon="inline-start" />
              ) : null}
              {tab.labelBidi ? <bdi>{tab.label}</bdi> : tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {HOME_LEADERBOARD_TABS.map((tab) => (
          <TabsContent key={tab.game} value={tab.game} className="pt-1">
            {tab.game === selectedGame ? (
              <LeaderboardPanel
                key={tab.game}
                game={tab.game}
                currentDisplayName={currentDisplayName}
                signedIn={signedIn}
                sessionPending={sessionPending}
                signInNext="/"
                headingAs="h4"
              />
            ) : null}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
