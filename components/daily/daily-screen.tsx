"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import {
  trackDailyStageCompleted,
  trackDailyStageSkipped,
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError } from "@/lib/api/game-post";
import type { GuestProofSubmission } from "@/lib/api/guest-claim-schemas";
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
import { getNextRiyadhMidnight, getRiyadhToday } from "@/lib/game/riyadh-date";
import { requestGuestStartToken } from "@/lib/hooks/use-guest-claim-flow";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}
          <HowToPlayDialog game="daily" />
        </div>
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
  const guestStartRef = useRef<{ puzzleDate: string; token: string | null } | null>(
    null,
  );
  const [guestClaimSubmission, setGuestClaimSubmission] =
    useState<GuestProofSubmission | null>(null);

  useEffect(() => {
    if (pageState.kind !== "ready") {
      return;
    }
    const existing = useDailyAttemptStore.getState();
    if (existing.puzzleDate !== pageState.puzzleDate || existing.record === null) {
      if (pageState.record === null) {
        trackGameStarted({
          game: "daily_puzzle",
          signedIn,
          puzzleDate: pageState.puzzleDate,
        });
      }
      seedDailyAttempt(pageState.puzzleDate, pageState.record ?? emptyDailyRecord());
    }

    if (!signedIn && guestStartRef.current?.puzzleDate !== pageState.puzzleDate) {
      let cancelled = false;
      guestStartRef.current = { puzzleDate: pageState.puzzleDate, token: null };
      void requestGuestStartToken({ game: "daily_puzzle" }).then((token) => {
        if (!cancelled && guestStartRef.current?.puzzleDate === pageState.puzzleDate) {
          guestStartRef.current = { puzzleDate: pageState.puzzleDate, token };
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [pageState, seedDailyAttempt, signedIn]);

  const [rolloverAvailable, setRolloverAvailable] = useState(false);
  const [focusNextStage, setFocusNextStage] = useState(false);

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

  const handleStageComplete = (
    outcome: DailyStageOutcome,
    meta?: { readonly skipped?: boolean },
  ) => {
    if (pageState.kind !== "ready") {
      return;
    }

    if (meta?.skipped) {
      playPuzzleCue("step");
      trackDailyStageSkipped({
        puzzleDate: pageState.puzzleDate,
        stageIndex: outcome.stageIndex,
        game: outcome.game,
        difficulty: outcome.difficulty,
        mistakes: outcome.mistakes,
        timeMs: outcome.timeMs,
        signedIn,
      });
    } else {
      trackDailyStageCompleted({
        puzzleDate: pageState.puzzleDate,
        stageIndex: outcome.stageIndex,
        game: outcome.game,
        difficulty: outcome.difficulty,
        passed: outcome.passed,
        mistakes: outcome.mistakes,
        timeMs: outcome.timeMs,
        signedIn,
      });
    }

    const currentCompleted = pageState.record?.completedStages ?? [];
    const nextCompleted = [
      ...currentCompleted.filter((item) => item.stageIndex !== outcome.stageIndex),
      outcome,
    ].sort((left, right) => left.stageIndex - right.stageIndex);

    recordStageOutcome(pageState.puzzleDate, outcome);

    if (!signedIn) {
      if (nextCompleted.length >= DAILY_STAGE_COUNT) {
        setFocusNextStage(false);
        const stagesPassed = nextCompleted.filter((stage) => stage.passed).length;
        playPuzzleCue(stagesPassed === DAILY_STAGE_COUNT ? "win" : "solve");
        const totalMistakes = nextCompleted.reduce(
          (sum, stage) => sum + stage.mistakes,
          0,
        );
        const totalTimeMs = nextCompleted.reduce((sum, stage) => sum + stage.timeMs, 0);
        const bundleOutcome = stagesPassed === DAILY_STAGE_COUNT ? "win" : "loss";

        trackGameFinished({
          game: "daily_puzzle",
          signedIn: false,
          result: stagesPassed === DAILY_STAGE_COUNT ? "won" : "lost",
          mistakes: totalMistakes,
          stagesPassed,
          timeMs: totalTimeMs,
          puzzleDate: pageState.puzzleDate,
        });
        markPwaGameCompleted();

        const guestToken =
          guestStartRef.current?.puzzleDate === pageState.puzzleDate
            ? guestStartRef.current.token
            : null;
        if (guestToken !== null) {
          setGuestClaimSubmission({
            game: "daily_puzzle",
            guest_start_token: guestToken,
            outcome: bundleOutcome,
            stages_passed: stagesPassed,
            total_mistakes: totalMistakes,
            elapsed_ms: totalTimeMs,
            stages: nextCompleted,
          });
        }
      } else {
        setFocusNextStage(true);
      }
      return;
    }

    const sessionToken = stateQuery.data?.session_token ?? null;
    if (sessionToken === null) {
      return;
    }

    if (nextCompleted.length < DAILY_STAGE_COUNT) {
      setFocusNextStage(true);
      draftSync.mutate({
        currentStageIndex: nextCompleted.length,
        completedStages: nextCompleted,
        session_token: sessionToken,
      });
      return;
    }

    setFocusNextStage(false);
    const stagesPassed = nextCompleted.filter((stage) => stage.passed).length;
    playPuzzleCue(stagesPassed === DAILY_STAGE_COUNT ? "win" : "solve");
    const totalMistakes = nextCompleted.reduce((sum, stage) => sum + stage.mistakes, 0);
    const totalTimeMs = nextCompleted.reduce((sum, stage) => sum + stage.timeMs, 0);

    trackGameFinished({
      game: "daily_puzzle",
      signedIn: true,
      result: stagesPassed === DAILY_STAGE_COUNT ? "won" : "lost",
      mistakes: totalMistakes,
      stagesPassed,
      timeMs: totalTimeMs,
      puzzleDate: pageState.puzzleDate,
    });
    markPwaGameCompleted();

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
        <DailyHeader
          rightSlot={<Skeleton className="h-5 w-14 rounded-4xl" aria-hidden="true" />}
        />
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
        finishPending={finish.isPending}
        finishSummary={finish.data ?? null}
        guestClaimSubmission={guestClaimSubmission}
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
          focusHeadingOnMount={focusNextStage}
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
