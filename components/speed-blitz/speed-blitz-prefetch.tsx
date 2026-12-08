import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { BlitzSurface } from "@/components/speed-blitz/blitz-surface";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedLeaderboard } from "@/lib/api/public-cache";
import {
  fetchBlitzStateForUser,
  fetchLeaderboardMeForUser,
  getCachedRequestMeSummary,
} from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { resolveBlitzWeekStart } from "@/lib/progression/speed-blitz";
import { createQueryClient } from "@/lib/query-client";
import {
  BLITZ_STATE_QUERY_KEY,
  LEADERBOARDS_QUERY_KEY,
  ME_QUERY_KEY,
} from "@/lib/query-keys";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function SpeedBlitzPrefetchFallback() {
  return (
    <BlitzSurface wide aria-busy="true" aria-label="التحدّي السريع">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-2xl font-bold leading-snug sm:text-3xl">التحدّي السريع</p>
          <Skeleton className="h-7 w-20 rounded-full" aria-hidden="true" />
        </div>
        <p className="leading-relaxed text-muted-foreground">
          تحدٍّ سريع متواصل لمدّة <bdi className="tabular-nums">90</bdi> ثانية: أجب بدقّة
          وسرعة لرفع الكومبو ونقاط كل سؤال.
        </p>
      </div>

      <div
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-8"
        aria-hidden="true"
      >
        <div className="flex flex-col gap-5">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-11 w-40 rounded-lg" />
        </div>
        <div className="flex flex-col gap-2.5 rounded-xl border bg-card p-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </div>
    </BlitzSurface>
  );
}

export async function SpeedBlitzPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const today = getRiyadhToday(new Date());
  const weekStart = resolveBlitzWeekStart(today);
  const queryClient = createQueryClient();

  const [boardResult, sessionResult] = await Promise.allSettled([
    getCachedLeaderboard("speed_blitz", weekStart),
    getSession(),
  ]);

  if (boardResult.status === "fulfilled") {
    queryClient.setQueryData(
      [LEADERBOARDS_QUERY_KEY, "speed_blitz", null, today],
      boardResult.value,
    );
  }

  const session = sessionResult.status === "fulfilled" ? sessionResult.value : null;
  const userId = session?.user.id ?? null;
  if (userId !== null) {
    const client = createSupabaseServiceRoleClient();
    const [blitzStateResult, meResult, leaderboardMeResult] = await Promise.allSettled([
      fetchBlitzStateForUser(client, userId, today),
      getCachedRequestMeSummary(userId, today),
      fetchLeaderboardMeForUser(client, userId, today),
    ]);
    if (blitzStateResult.status === "fulfilled" && blitzStateResult.value !== null) {
      queryClient.setQueryData(
        [BLITZ_STATE_QUERY_KEY, userId, today],
        blitzStateResult.value,
      );
    }
    if (meResult.status === "fulfilled" && meResult.value !== null) {
      queryClient.setQueryData([ME_QUERY_KEY, userId], meResult.value);
    }
    if (
      leaderboardMeResult.status === "fulfilled" &&
      leaderboardMeResult.value !== null
    ) {
      queryClient.setQueryData(
        [LEADERBOARDS_QUERY_KEY, "me", userId, today],
        leaderboardMeResult.value,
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
