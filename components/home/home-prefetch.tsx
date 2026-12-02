import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  getCachedDailyBundle,
  getCachedLeaderboard,
} from "@/lib/api/public-cache";
import { fetchDailyStateForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { DAILY_PUZZLE_QUERY_KEY } from "@/lib/daily/fetch-daily";
import { DAILY_STATE_QUERY_KEY } from "@/lib/daily/fetch-daily-state";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/fetch-leaderboard";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createQueryClient } from "@/lib/query-client";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

function tryGetPuzzleNumber(launchDate: string, today: string): number | null {
  try {
    return getPuzzleNumber(launchDate, today);
  } catch {
    return null;
  }
}

export function TodayPuzzleCardFallback() {
  return (
    <div
      className="flex h-full flex-col gap-3 rounded-lg border bg-card px-4 py-4"
      aria-busy="true"
    >
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-6 w-56" />
      <Skeleton className="mt-auto h-11 w-40" />
      <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
    </div>
  );
}

export function HomeLeaderboardsFallback() {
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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6" aria-hidden="true">
        <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
        <div className="hidden flex-col gap-2 rounded-xl border bg-card p-4 lg:flex">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </div>
    </section>
  );
}

export async function HomeDailyPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const today = getRiyadhToday(new Date());
  const { MADARIK_LAUNCH_DATE } = getServerEnv();
  const puzzleNumber = tryGetPuzzleNumber(MADARIK_LAUNCH_DATE, today);
  const queryClient = createQueryClient();

  const [bundleResult, sessionResult] = await Promise.allSettled([
    puzzleNumber !== null
      ? getCachedDailyBundle(today, puzzleNumber)
      : Promise.resolve(null),
    getSession(),
  ]);

  if (bundleResult.status === "fulfilled" && bundleResult.value !== null) {
    queryClient.setQueryData([DAILY_PUZZLE_QUERY_KEY, today], bundleResult.value);
  }

  const userId =
    sessionResult.status === "fulfilled" ? (sessionResult.value?.user.id ?? null) : null;
  if (userId !== null) {
    try {
      const dailyState = await fetchDailyStateForUser(
        createSupabaseServiceRoleClient(),
        userId,
        today,
      );
      if (dailyState !== null) {
        queryClient.setQueryData([DAILY_STATE_QUERY_KEY, userId, today], dailyState);
      }
    } catch {
      // Client query handles retryable errors cleanly.
    }
  }

  return (
    <RiyadhTodayProvider value={today}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </RiyadhTodayProvider>
  );
}

export async function HomeLeaderboardPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const today = getRiyadhToday(new Date());
  const weekStart = resolveBlitzWeekStart(today);
  const queryClient = createQueryClient();

  const [blitzResult, xpResult] = await Promise.allSettled([
    getCachedLeaderboard("speed_blitz", weekStart),
    getCachedLeaderboard("xp", null),
  ]);

  if (blitzResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "speed_blitz", null, today],
      blitzResult.value,
    );
  }
  if (xpResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "xp", null, today],
      xpResult.value,
    );
  }

  return (
    <RiyadhTodayProvider value={today}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </RiyadhTodayProvider>
  );
}
