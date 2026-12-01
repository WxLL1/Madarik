"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DifficultyLegend } from "@/components/difficulty-legend";
import { GamePostError } from "@/lib/api/game-post";
import { DailyFetchError } from "@/lib/daily/fetch-daily";
import { DailyStateFetchError } from "@/lib/daily/fetch-daily-state";
import {
  selectDailyAttempt,
  useDailyAttemptStore,
} from "@/lib/daily/daily-attempt-store";
import { useDailyAttemptSync } from "@/lib/daily/use-daily-attempt-sync";
import { resolveDailyPageState, type DailyFetchStatus } from "@/lib/daily/page-state";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { useDailyState } from "@/lib/daily/use-daily-state";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { getNextRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import type { DailyGameState } from "@/lib/game/daily-connections";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { dailyRecordSchema, type DailyRecord } from "@/lib/daily/daily-record";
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
  const { user, isPending: authPending } = useMadarikSession();
  const userId = user?.id ?? null;
  const signedIn = user !== null;
  const me = useMe();

  /* The server is the source of truth for a signed-in user's day (PRD §5.1);
   * the query stays disabled for guests, who never issue the request. */
  const stateQuery = useDailyState(userId, puzzleDate);
  const memoryRecord = useDailyAttemptStore((state) =>
    selectDailyAttempt(state, puzzleDate),
  );
  const query = useDailyPuzzle(puzzleDate);

  const fetchStatus: DailyFetchStatus = query.isPending
    ? "pending"
    : query.isError
      ? "error"
      : "success";

  const serverStateStatus = stateQuery.isPending
    ? "pending"
    : stateQuery.isError
      ? "error"
      : "success";

  const pageState = resolveDailyPageState({
    puzzleDate,
    authPending,
    signedIn,
    serverStateStatus,
    serverStateErrorCode:
      stateQuery.error instanceof DailyStateFetchError ? stateQuery.error.code : null,
    serverState: stateQuery.data ?? null,
    memoryRecord,
    fetchStatus,
    fetchErrorCode:
      query.error instanceof DailyFetchError ? query.error.code : undefined,
    payload: query.data,
  });

  const handleRetry = () => {
    /* Manual refetches bypass the query's enabled gate, so the server state
     * is only re-requested for a signed-in user — guests never issue it. */
    if (signedIn) {
      void stateQuery.refetch();
    }
    void query.refetch();
  };

  /* The session layer (PRD §5.1): every submission lands in the memory store
   * first — the board never waits on the network — and a signed-in user's
   * writes go to the server: the draft upsert after each non-terminal guess,
   * the finish post on the terminal one. */
  const recordDailyGuess = useDailyAttemptStore(
    (state) => state.actions.recordDailyGuess,
  );
  const { draftSync, finish } = useDailyAttemptSync();

  const handleAttemptSubmit = (attempt: DailyGameState, timeMs: number) => {
    if (puzzleDate === null) {
      return;
    }

    const record: DailyRecord = dailyRecordSchema.parse({
      status: attempt.status,
      guesses: attempt.guesses,
      mistakes: attempt.mistakes,
      timeMs,
    });
    recordDailyGuess(puzzleDate, record);

    if (!signedIn || attempt.status === "in_progress") {
      if (signedIn) {
        draftSync.mutate({
          mistakes: attempt.mistakes,
          guesses: record.guesses,
        });
      }
      return;
    }

    finish.mutate({
      outcome: attempt.status === "won" ? "win" : "loss",
      mistakes: attempt.mistakes,
      elapsed_ms: timeMs,
      guesses: record.guesses,
    });
  };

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
    screen = <DailyEmptyState isRetrying={query.isFetching} onRetry={handleRetry} />;
  } else if (pageState.kind === "error") {
    screen = (
      <DailyErrorState
        message={pageState.message}
        isRetrying={stateQuery.isFetching || query.isFetching}
        onRetry={handleRetry}
      />
    );
  } else if (pageState.kind === "already-played") {
    const finishFailure =
      finish.isError &&
      finish.error instanceof GamePostError &&
      (finish.error.code !== "DAILY_RESULT_EXISTS" || stateQuery.data?.result === null)
        ? { code: finish.error.code }
        : undefined;

    screen = (
      <DailyResultState
        puzzleDate={pageState.puzzleDate}
        record={pageState.record}
        payload={pageState.payload}
        signedIn={signedIn}
        finishSummary={finish.data ?? null}
        achievementCatalog={me.data?.achievements}
        finishFailure={finishFailure}
        onRetryFinish={
          finishFailure === undefined || finish.isPending || !finish.variables
            ? undefined
            : () => finish.mutate(finish.variables!)
        }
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
          onSubmit={handleAttemptSubmit}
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
