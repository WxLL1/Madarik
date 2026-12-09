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
        <Skeleton className="h-5 w-14 rounded-4xl" aria-hidden="true" />
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        جولة يومية من <bdi className="tabular-nums">6</bdi> مراحل تجمع ألعاب المنصّة الست
        بصعوبة موزونة (سهل ← صعب ← متوسط وهكذا).
      </p>
      <DailyLoadingState />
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
