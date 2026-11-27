"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DifficultyLegend } from "@/components/difficulty-legend";
import { DailyFetchError } from "@/lib/daily/fetch-daily";
import { resolveDailyPageState, type DailyFetchStatus } from "@/lib/daily/page-state";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { getNextRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { useMadarikHydration, useMadarikStore } from "@/lib/store/madarik-store";
import { DailyResultState } from "./daily-result-state";
import { DailyEmptyState } from "./daily-empty-state";
import { DailyErrorState } from "./daily-error-state";
import { DailyLoadingState } from "./daily-loading-state";
import { DailyPlayableState } from "./daily-playable-state";
import { DailyRolloverPrompt } from "./daily-rollover-prompt";
import { DailySurface } from "./daily-surface";

/**
 * The static header shared by the loading and playable states. It must render
 * as one persistent subtree (same component type, same position) so the
 * loading→playable swap reconciles it in place instead of remounting it: a
 * remounted LCP element becomes a new candidate and can supersede the early
 * paint with a post-hydration one (M10.3: /daily LCP 3032ms → ~1s).
 */
function DailyHeader({ rightSlot }: { readonly rightSlot: ReactNode }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        {rightSlot}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
      </p>
      <DifficultyLegend />
    </>
  );
}

export function DailyScreen() {
  /* The Riyadh date is a client-only snapshot; see useRiyadhToday. */
  const puzzleDate = useRiyadhToday();
  const hydrationReady = useMadarikHydration();
  const dailyRecord = useMadarikStore((state) =>
    puzzleDate !== null && hydrationReady ? state.daily[puzzleDate] : undefined,
  );
  const query = useDailyPuzzle(puzzleDate);

  const fetchStatus: DailyFetchStatus = query.isPending
    ? "pending"
    : query.isError
      ? "error"
      : "success";

  const pageState = resolveDailyPageState({
    hydrationReady,
    puzzleDate,
    dailyRecord,
    fetchStatus,
    fetchErrorCode:
      query.error instanceof DailyFetchError ? query.error.code : undefined,
    payload: query.data,
  });

  /* Midnight rollover without reload (PRD §10): the session's day stays fixed,
   * a timer wakes exactly at the next Riyadh boundary and a visibility check
   * covers throttled background tabs; when the day has moved on, the player is
   * prompted to refresh and decides when to switch. */
  const [rolloverAvailable, setRolloverAvailable] = useState(false);

  useEffect(() => {
    if (puzzleDate === null) {
      return;
    }

    const check = () => {
      if (getRiyadhToday(new Date()) !== puzzleDate) {
        setRolloverAvailable(true);
        return;
      }
      timer = schedule();
    };
    const schedule = () => {
      const now = new Date();
      const delay = Math.max(
        1000,
        getNextRiyadhMidnight(now).getTime() - now.getTime() + 1000,
      );
      return window.setTimeout(check, delay);
    };
    let timer = schedule();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        check();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [puzzleDate]);

  let screen: ReactNode;
  if (pageState.kind === "loading") {
    screen = (
      <DailySurface aria-busy="true" aria-label="لغز اليوم">
        <DailyHeader rightSlot={<Skeleton className="h-5 w-14 rounded-4xl" />} />
        <DailyLoadingState />
      </DailySurface>
    );
  } else if (pageState.kind === "empty") {
    screen = (
      <DailyEmptyState
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  } else if (pageState.kind === "error") {
    screen = (
      <DailyErrorState
        code={pageState.code}
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  } else if (pageState.kind === "already-played") {
    screen = (
      <DailyResultState
        puzzleDate={pageState.puzzleDate}
        record={pageState.record}
        payload={pageState.payload}
      />
    );
  } else {
    screen = (
      <DailySurface aria-label="لغز اليوم">
        <DailyHeader
          rightSlot={
            <Badge variant="secondary" className="tabular-nums">
              رقم <bdi>{pageState.payload.number}</bdi>
            </Badge>
          }
        />
        <DailyPlayableState
          puzzleDate={pageState.puzzleDate}
          payload={pageState.payload}
          record={pageState.record}
        />
      </DailySurface>
    );
  }

  return (
    <>
      {rolloverAvailable && (
        <DailyRolloverPrompt onRefresh={() => window.location.reload()} />
      )}
      {screen}
    </>
  );
}
