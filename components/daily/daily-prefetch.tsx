import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { DailyLoadingState } from "@/components/daily/daily-loading-state";
import { DailySurface } from "@/components/daily/daily-surface";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { fetchDailyStateForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { DAILY_PUZZLE_QUERY_KEY, DAILY_STATE_QUERY_KEY } from "@/lib/query-keys";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createQueryClient } from "@/lib/query-client";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function DailyPrefetchFallback() {
  return (
    <DailySurface wide aria-busy="true" aria-label="لغز اليوم">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-2xl font-bold leading-snug">لغز اليوم</p>
        <Skeleton className="h-5 w-14 rounded-full" aria-hidden="true" />
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        جولة يومية من <bdi className="tabular-nums">6</bdi> مراحل تجمع ألعاب المنصّة الست
        بصعوبة موزونة (سهل ← صعب ← متوسط وهكذا).
      </p>
      <Skeleton className="h-19.5 w-full rounded-lg lg:hidden" aria-hidden="true" />
      <div className="hidden lg:grid lg:grid-cols-6 lg:gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-15 rounded-lg" />
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border bg-card/60 p-3.5 sm:p-6">
        <div
          className="flex items-center justify-between border-b pb-3"
          aria-hidden="true"
        >
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="flex min-h-104 flex-col justify-between gap-4">
          <DailyLoadingState />
        </div>
        <div className="flex justify-center border-t pt-3" aria-hidden="true">
          <Skeleton className="h-11 w-32 rounded-lg" />
        </div>
      </div>
    </DailySurface>
  );
}

export async function DailyPrefetch({ children }: { readonly children: ReactNode }) {
  await connection();
  const today = getRiyadhToday(new Date());
  const { MADARIK_LAUNCH_DATE } = getServerEnv();
  const queryClient = createQueryClient();

  const [bundleResult, sessionResult] = await Promise.allSettled([
    (async () => {
      const number = getPuzzleNumber(MADARIK_LAUNCH_DATE, today);
      return getCachedDailyBundle(today, number);
    })(),
    getSession(),
  ]);

  if (bundleResult.status === "fulfilled") {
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
