"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { DailyFetchError } from "@/lib/daily/fetch-daily";
import { resolveDailyPageState, type DailyFetchStatus } from "@/lib/daily/page-state";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { getNextRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { useMadarikHydration, useMadarikStore } from "@/lib/store/madarik-store";
import { DailyResultState } from "./daily-result-state";
import { DailyEmptyState } from "./daily-empty-state";
import { DailyErrorState } from "./daily-error-state";
import { DailyLoadingState } from "./daily-loading-state";
import { DailyPlayableState } from "./daily-playable-state";
import { DailyRolloverPrompt } from "./daily-rollover-prompt";

/* No real subscription: the Riyadh date is stable for the whole session, so
 * the client snapshot never changes after hydration and nothing re-fires. */
const subscribeToClock = () => () => undefined;
const readRiyadhToday = () => getRiyadhToday(new Date());
const readNoDate = () => null;

export function DailyScreen() {
  /* Reading the clock in render would bake a stale day into the prerendered
   * HTML (Next blocks unstable values in prerender), so the Riyadh date is a
   * client-only snapshot: the server renders without one, the client reads
   * it after hydration. The session's day stays fixed; the rollover watcher
   * below prompts the player when the next Riyadh midnight has passed. */
  const puzzleDate = useSyncExternalStore(
    subscribeToClock,
    readRiyadhToday,
    readNoDate,
  );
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
    screen = <DailyLoadingState />;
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
      <DailyPlayableState
        puzzleDate={pageState.puzzleDate}
        payload={pageState.payload}
        record={pageState.record}
      />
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
