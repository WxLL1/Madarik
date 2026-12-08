import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCachedDailyBundle, getCachedLeaderboard } from "@/lib/api/public-cache";
import {
  fetchDailyStateForUser,
  fetchLeaderboardMeForUser,
  getCachedRequestMeSummary,
} from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createQueryClient } from "@/lib/query-client";
import {
  DAILY_PUZZLE_QUERY_KEY,
  DAILY_STATE_QUERY_KEY,
  LEADERBOARDS_QUERY_KEY,
  ME_QUERY_KEY,
} from "@/lib/query-keys";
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
      className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 lg:h-full"
      aria-busy="true"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-12 w-full sm:h-6 sm:w-5/6" />
      <Skeleton className="mt-auto h-11 w-32" />
      <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
    </div>
  );
}

export function ProfileStreakStripFallback() {
  return (
    <section
      aria-label="ملخص الحساب والسلسلة"
      aria-busy="true"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <Skeleton className="h-6 w-64 max-w-full" />
      <Skeleton className="h-11 w-32 shrink-0" />
      <p className="sr-only">جارٍ تحميل ملخص الحساب…</p>
    </section>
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
          أفضل النتائج في التحدّي السريع الأسبوعي، ونقاط الأسبوع، والترتيب التراكمي لنقاط
          الخبرة.
        </p>
      </div>
      <div
        className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5"
        aria-hidden="true"
      >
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

  const session = sessionResult.status === "fulfilled" ? sessionResult.value : null;
  const userId = session?.user.id ?? null;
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
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <RiyadhTodayProvider value={today}>
        <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
      </RiyadhTodayProvider>
    </ServerSessionProvider>
  );
}

export async function HomeMePrefetch({ children }: { readonly children: ReactNode }) {
  await connection();
  const today = getRiyadhToday(new Date());
  const queryClient = createQueryClient();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  if (session !== null) {
    const me = await getCachedRequestMeSummary(session.user.id, today);
    if (me !== null) {
      queryClient.setQueryData([ME_QUERY_KEY, session.user.id], me);
    }
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </ServerSessionProvider>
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

  const [blitzResult, weeklyXpResult, xpResult, sessionResult] =
    await Promise.allSettled([
      getCachedLeaderboard("speed_blitz", weekStart),
      getCachedLeaderboard("weekly_xp", weekStart),
      getCachedLeaderboard("xp", null),
      getSession(),
    ]);

  if (blitzResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "speed_blitz", null, today],
      blitzResult.value,
    );
  }
  if (weeklyXpResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "weekly_xp", null, today],
      weeklyXpResult.value,
    );
  }
  if (xpResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "xp", null, today],
      xpResult.value,
    );
  }

  const session = sessionResult.status === "fulfilled" ? sessionResult.value : null;
  if (session !== null) {
    const leaderboardMe = await fetchLeaderboardMeForUser(
      createSupabaseServiceRoleClient(),
      session.user.id,
      today,
    );
    if (leaderboardMe !== null) {
      queryClient.setQueryData(
        [LEADERBOARDS_QUERY_KEY, "me", session.user.id, today],
        leaderboardMe,
      );
    }
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <RiyadhTodayProvider value={today}>
        <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
      </RiyadhTodayProvider>
    </ServerSessionProvider>
  );
}
