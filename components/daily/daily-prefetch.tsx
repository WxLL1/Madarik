import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { DailyLoadingState } from "@/components/daily/daily-loading-state";
import { DailySurface } from "@/components/daily/daily-surface";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { DAILY_PUZZLE_QUERY_KEY } from "@/lib/daily/fetch-daily";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getServerEnv } from "@/lib/env.server";
import { getPuzzleNumber, getRiyadhToday } from "@/lib/game/riyadh-date";
import { createQueryClient } from "@/lib/query-client";

export function DailyPrefetchFallback() {
  return (
    <DailySurface wide aria-busy="true" aria-label="لغز اليوم">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        <span className="h-5 w-14" aria-hidden="true" />
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        جولة يومية من <bdi className="tabular-nums">6</bdi> مراحل تجمع ألعاب المنصّة
        الست بصعوبة موزونة (سهل ← صعب ← متوسط وهكذا).
      </p>
      <DailyLoadingState />
    </DailySurface>
  );
}

export async function DailyPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const today = getRiyadhToday(new Date());
  const { MADARIK_LAUNCH_DATE } = getServerEnv();
  const queryClient = createQueryClient();

  try {
    const number = getPuzzleNumber(MADARIK_LAUNCH_DATE, today);
    const bundle = await getCachedDailyBundle(today, number);
    queryClient.setQueryData([DAILY_PUZZLE_QUERY_KEY, today], bundle);
  } catch {
    // Client query surfaces empty/retry UI if today's bundle is unavailable.
  }

  return (
    <RiyadhTodayProvider value={today}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </RiyadhTodayProvider>
  );
}
