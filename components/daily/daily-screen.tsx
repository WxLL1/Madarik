"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import {
  trackDailyFinished,
  trackDailyStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError } from "@/lib/api/game-post";
import {
  emptyDailyRecord,
  selectDailyAttempt,
  useDailyAttemptStore,
} from "@/lib/daily/daily-attempt-store";
import { DailyFetchError } from "@/lib/daily/fetch-daily";
import { DailyStateFetchError } from "@/lib/daily/fetch-daily-state";
import { resolveDailyPageState, type DailyFetchStatus } from "@/lib/daily/page-state";
import { useDailyAttemptSync } from "@/lib/daily/use-daily-attempt-sync";
import { useDailyPuzzle } from "@/lib/daily/use-daily-puzzle";
import { useDailyState } from "@/lib/daily/use-daily-state";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { DAILY_STAGE_COUNT, type DailyStageOutcome } from "@/lib/game/daily-bundle";
import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { getNextRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { DailyEmptyState } from "./daily-empty-state";
import { DailyErrorState } from "./daily-error-state";
import { DailyLoadingState } from "./daily-loading-state";
import { DailyResultState } from "./daily-result-state";
import { DailyRolloverPrompt } from "./daily-rollover-prompt";
import { DailyStageRunner } from "./daily-stage-runner";
import { DailyStepper } from "./daily-stepper";
import { DailySurface } from "./daily-surface";

function DailyHeader({ rightSlot }: { readonly rightSlot: ReactNode }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        {rightSlot}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        جولة يومية من <bdi className="tabular-nums">6</bdi> مراحل تجمع ألعاب المنصّة الست
        بصعوبة موزونة (سهل ← صعب ← متوسط وهكذا).
      </p>
    </>
  );
}

export function DailyScreen() {
  const puzzleDate = useRiyadhToday();
  const { user, isPending: authPending } = useMadarikSession();
  const userId = user?.id ?? null;
  const signedIn = user !== null;
  const me = useMe();

  const stateQuery = useDailyState(userId, puzzleDate);
  const memoryRecord = useDailyAttemptStore((state) =>
    selectDailyAttempt(state, puzzleDate),
  );
  const seedDailyAttempt = useDailyAttemptStore(
    (state) => state.actions.seedDailyAttempt,
  );
  const recordStageOutcome = useDailyAttemptStore(
    (state) => state.actions.recordStageOutcome,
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

  const { draftSync, finish } = useDailyAttemptSync();

  useEffect(() => {
    if (pageState.kind !== "ready") {
      return;
    }
    const existing = useDailyAttemptStore.getState();
    if (existing.puzzleDate !== pageState.puzzleDate || existing.record === null) {
      if (pageState.record === null) {
        trackDailyStarted(pageState.puzzleDate);
      }
      seedDailyAttempt(pageState.puzzleDate, pageState.record ?? emptyDailyRecord());
    }
  }, [pageState, seedDailyAttempt]);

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

  const handleRetry = () => {
    if (signedIn) {
      void stateQuery.refetch();
    }
    void query.refetch();
  };

  const handleStageComplete = (outcome: DailyStageOutcome) => {
    if (pageState.kind !== "ready") {
      return;
    }

    const currentCompleted = pageState.record?.completedStages ?? [];
    const nextCompleted = [
      ...currentCompleted.filter((item) => item.stageIndex !== outcome.stageIndex),
      outcome,
    ].sort((left, right) => left.stageIndex - right.stageIndex);

    recordStageOutcome(pageState.puzzleDate, outcome);

    if (!signedIn) {
      if (nextCompleted.length >= DAILY_STAGE_COUNT) {
        const passed = nextCompleted.filter((stage) => stage.passed).length;
        const mistakes = nextCompleted.reduce((sum, stage) => sum + stage.mistakes, 0);
        const timeMs = nextCompleted.reduce((sum, stage) => sum + stage.timeMs, 0);
        trackDailyFinished({
          puzzleDate: pageState.puzzleDate,
          result: passed === DAILY_STAGE_COUNT ? "won" : "lost",
          mistakes: Math.min(mistakes, MAX_DAILY_MISTAKES),
          timeMs,
        });
      }
      return;
    }

    const sessionToken = stateQuery.data?.session_token ?? null;
    if (sessionToken === null) {
      return;
    }

    if (nextCompleted.length < DAILY_STAGE_COUNT) {
      draftSync.mutate({
        currentStageIndex: nextCompleted.length,
        completedStages: nextCompleted,
        session_token: sessionToken,
      });
      return;
    }

    const stagesPassed = nextCompleted.filter((stage) => stage.passed).length;
    const totalMistakes = nextCompleted.reduce((sum, stage) => sum + stage.mistakes, 0);
    const totalTimeMs = nextCompleted.reduce((sum, stage) => sum + stage.timeMs, 0);

    trackDailyFinished({
      puzzleDate: pageState.puzzleDate,
      result: stagesPassed === DAILY_STAGE_COUNT ? "won" : "lost",
      mistakes: Math.min(totalMistakes, MAX_DAILY_MISTAKES),
      timeMs: totalTimeMs,
    });

    finish.mutate({
      outcome: stagesPassed === DAILY_STAGE_COUNT ? "win" : "loss",
      stages_passed: stagesPassed,
      total_mistakes: totalMistakes,
      elapsed_ms: totalTimeMs,
      stages: nextCompleted,
      session_token: sessionToken,
    });
  };

  let screen: ReactNode;
  if (pageState.kind === "loading") {
    screen = (
      <DailySurface wide aria-busy="true" aria-label="لغز اليوم">
        <DailyHeader rightSlot={<span className="h-5 w-14" aria-hidden="true" />} />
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
    const currentRecord = pageState.record ?? emptyDailyRecord();
    const activeStage =
      pageState.payload.stages[currentRecord.currentStageIndex] ??
      pageState.payload.stages[0]!;
    const nextStage = pageState.payload.stages[activeStage.stageIndex + 1] ?? null;

    screen = (
      <DailySurface wide aria-label="لغز اليوم">
        <DailyHeader
          rightSlot={
            <Badge variant="secondary" className="tabular-nums">
              رقم <bdi>{pageState.payload.number}</bdi>
            </Badge>
          }
        />
        <DailyStepper
          stages={pageState.payload.stages}
          currentStageIndex={activeStage.stageIndex}
          completedStages={currentRecord.completedStages}
        />
        <DailyStageRunner
          key={`${pageState.puzzleDate}-${activeStage.stageIndex}`}
          puzzleDate={pageState.puzzleDate}
          stage={activeStage}
          nextGame={nextStage?.game ?? null}
          isLastStage={activeStage.stageIndex === DAILY_STAGE_COUNT - 1}
          finishPending={finish.isPending}
          onStageComplete={handleStageComplete}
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
