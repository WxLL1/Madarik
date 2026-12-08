"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError, type GamePostErrorCode } from "@/lib/api/game-post";
import { getSpeedBlitzProgress } from "@/lib/api/me";
import type { BlitzFinishResponse } from "@/lib/api/speed-blitz";
import {
  applyBlitzAnswerAck,
  beginBlitzAnswer,
  cancelBlitzAnswerPending,
  createBlitzRunSession,
  finishBlitzRunSession,
  type BlitzRunSessionState,
} from "@/lib/game/speed-blitz-run";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { BLITZ_MAX_RUNS_PER_DAY } from "@/lib/progression/speed-blitz";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { BlitzStateFetchError } from "@/lib/speed-blitz/fetch-blitz-state";
import {
  useBlitzAnswer,
  useBlitzFinish,
  useBlitzStart,
} from "@/lib/speed-blitz/use-blitz-run";
import { useBlitzState } from "@/lib/speed-blitz/use-blitz-state";
import { BlitzPlayStage } from "./blitz-play-stage";
import { BlitzResultState } from "./blitz-result-state";
import { BlitzStartState } from "./blitz-start-state";

interface ActiveBlitzRun {
  readonly instanceId: number;
  readonly session: BlitzRunSessionState;
  readonly guestToken: string | null;
  readonly preRunPersonalBest: number | null;
  readonly preRunWeeklyBest: number | null;
}

/**
 * /speed-blitz screen (PRD §5.16). Orchestrates start → 90-second play →
 * end screen with rewards and weekly leaderboard. Serializes any in-flight
 * answer request before closing the run so the final tap is never lost.
 */
export function SpeedBlitzScreen() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = me.data?.profile.displayName ?? user?.name ?? null;
  const blitzState = useBlitzState();
  const startMutation = useBlitzStart();
  const answerMutation = useBlitzAnswer();
  const finishMutation = useBlitzFinish();

  const meProgress = signedIn ? getSpeedBlitzProgress(me.data) : undefined;
  const fallbackPersonalBest = meProgress?.bestScore ?? 0;
  const fallbackPlays = meProgress?.plays ?? 0;

  const statsPending = sessionPending || (signedIn && blitzState.isPending);
  const stateErrorCode =
    signedIn && blitzState.isError
      ? blitzState.error instanceof BlitzStateFetchError
        ? blitzState.error.code
        : ("INTERNAL_ERROR" as const)
      : null;

  const [activeRun, setActiveRun] = useState<ActiveBlitzRun | null>(null);
  const [answerErrorCode, setAnswerErrorCode] = useState<GamePostErrorCode | null>(
    null,
  );
  const [finishingTransition, setFinishingTransition] = useState(false);

  const instanceCounterRef = useRef(1);
  const inFlightAnswerRef = useRef<Promise<void> | null>(null);
  const closingStartedRef = useRef(false);
  const activeRunRef = useRef<ActiveBlitzRun | null>(null);

  const commitActiveRun = useCallback(
    (
      updater:
        | ActiveBlitzRun
        | null
        | ((previous: ActiveBlitzRun | null) => ActiveBlitzRun | null),
    ) => {
      setActiveRun((previous) => {
        const next = typeof updater === "function" ? updater(previous) : updater;
        activeRunRef.current = next;
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    activeRunRef.current = activeRun;
  }, [activeRun]);

  const startMutateAsync = startMutation.mutateAsync;
  const startReset = startMutation.reset;
  const answerMutateAsync = answerMutation.mutateAsync;
  const answerReset = answerMutation.reset;
  const finishMutateAsync = finishMutation.mutateAsync;
  const finishReset = finishMutation.reset;

  const finalizeRun = useCallback(
    async (endedEarly: boolean) => {
      if (closingStartedRef.current) {
        return;
      }
      closingStartedRef.current = true;
      setFinishingTransition(true);

      // Await any in-flight answer POST before closing the run so the 5 s
      // close grace window includes the final tap and never hits RUN_NOT_OPEN.
      if (inFlightAnswerRef.current !== null) {
        try {
          await inFlightAnswerRef.current;
        } catch {
          // Handled inside handleAnswer; proceed to close with server truth.
        }
      }

      const current = activeRunRef.current;
      if (current === null) {
        setFinishingTransition(false);
        return;
      }

      if (current.session.mode === "guest") {
        commitActiveRun((previous) =>
          previous === null
            ? null
            : {
                ...previous,
                session: finishBlitzRunSession(previous.session, { endedEarly }),
              },
        );
        trackGameFinished({
          game: "speed_blitz",
          signedIn: false,
          result: "completed",
          score: current.session.score,
        });
        markPwaGameCompleted();
        setFinishingTransition(false);
        return;
      }

      // Transition to the result screen immediately while the finish POST
      // resolves, mirroring N-Back and Reverse Recall.
      commitActiveRun((previous) =>
        previous === null
          ? null
          : {
              ...previous,
              session: finishBlitzRunSession(previous.session, { endedEarly }),
            },
      );
      markPwaGameCompleted();
      setFinishingTransition(false);

      try {
        const result: BlitzFinishResponse = await finishMutateAsync({
          runId: current.session.runId,
        });
        trackGameFinished({
          game: "speed_blitz",
          signedIn: true,
          result: "completed",
          score: result.run.score,
        });
        commitActiveRun((previous) =>
          previous === null || previous.instanceId !== current.instanceId
            ? previous
            : {
                ...previous,
                session: finishBlitzRunSession(previous.session, {
                  endedEarly,
                  finalRun: result.run,
                }),
              },
        );
      } catch {
        trackGameFinished({
          game: "speed_blitz",
          signedIn: true,
          result: "completed",
          score: current.session.score,
        });
        // Error surfaces through finishMutation.error with explicit retry.
      }
    },
    [commitActiveRun, finishMutateAsync],
  );

  const handleStart = useCallback(async () => {
    if (startMutation.isPending) {
      return;
    }

    const baselinePersonalBest = signedIn
      ? Math.max(
          blitzState.data?.personalBestScore ?? 0,
          fallbackPersonalBest,
          activeRunRef.current?.preRunPersonalBest ?? 0,
          finishMutation.data?.run.score ?? 0,
        )
      : null;
    const priorWeeklyCandidates = [
      blitzState.data?.weeklyBestScore ?? null,
      activeRunRef.current?.preRunWeeklyBest ?? null,
      finishMutation.isSuccess ? finishMutation.data.run.score : null,
    ].filter((value): value is number => value !== null);
    const baselineWeeklyBest =
      signedIn && priorWeeklyCandidates.length > 0
        ? Math.max(...priorWeeklyCandidates)
        : null;

    answerReset();
    finishReset();
    setAnswerErrorCode(null);
    setFinishingTransition(false);
    closingStartedRef.current = false;

    try {
      const started = await startMutateAsync({ signedIn });
      trackGameStarted({ game: "speed_blitz", signedIn });
      const instanceId = instanceCounterRef.current;
      instanceCounterRef.current += 1;

      commitActiveRun({
        instanceId,
        session: createBlitzRunSession({
          mode: started.mode,
          runId: started.runId,
          questions: started.questions,
        }),
        guestToken: started.guestToken,
        preRunPersonalBest: baselinePersonalBest,
        preRunWeeklyBest: baselineWeeklyBest,
      });
    } catch {
      // Error surfaces through startMutation.error.
    }
  }, [
    answerReset,
    blitzState.data?.personalBestScore,
    blitzState.data?.weeklyBestScore,
    commitActiveRun,
    fallbackPersonalBest,
    finishMutation.data,
    finishMutation.isSuccess,
    finishReset,
    signedIn,
    startMutateAsync,
    startMutation.isPending,
  ]);

  const handleAnswer = useCallback(
    (answer: string) => {
      const current = activeRunRef.current;
      if (
        current === null ||
        current.session.status !== "playing" ||
        current.session.currentQuestion === null ||
        current.session.pendingQuestionId !== null ||
        closingStartedRef.current
      ) {
        return;
      }

      const questionId = current.session.currentQuestion.id;
      const locked = beginBlitzAnswer(current.session, questionId, answer);
      if (locked === current.session) {
        return;
      }

      setAnswerErrorCode(null);
      commitActiveRun((previous) =>
        previous === null || previous.instanceId !== current.instanceId
          ? previous
          : { ...previous, session: locked },
      );

      const requestPromise = (async () => {
        try {
          const outcome = await answerMutateAsync({
            signedIn: current.session.mode === "signed_in",
            runId: current.session.runId,
            guestToken: current.guestToken,
            questionId,
            answer,
          });

          let shouldFinishExhausted = false;
          commitActiveRun((previous) => {
            if (previous === null || previous.instanceId !== current.instanceId) {
              return previous;
            }
            const nextSession = applyBlitzAnswerAck(previous.session, outcome.ack);
            shouldFinishExhausted = nextSession.exhausted;
            return {
              ...previous,
              session: nextSession,
              guestToken: outcome.nextGuestToken ?? previous.guestToken,
            };
          });

          if (shouldFinishExhausted) {
            void finalizeRun(false);
          }
        } catch (error) {
          const code =
            error instanceof GamePostError ? error.code : ("INTERNAL_ERROR" as const);

          if (code === "WINDOW_CLOSED" || code === "RUN_NOT_OPEN") {
            commitActiveRun((previous) =>
              previous === null || previous.instanceId !== current.instanceId
                ? previous
                : {
                    ...previous,
                    session: cancelBlitzAnswerPending(previous.session),
                  },
            );
            void finalizeRun(false);
            return;
          }

          setAnswerErrorCode(code);
          commitActiveRun((previous) =>
            previous === null || previous.instanceId !== current.instanceId
              ? previous
              : {
                  ...previous,
                  session: cancelBlitzAnswerPending(previous.session),
                },
          );
        } finally {
          inFlightAnswerRef.current = null;
        }
      })();

      inFlightAnswerRef.current = requestPromise;
    },
    [answerMutateAsync, commitActiveRun, finalizeRun],
  );

  // Close cleanly if the bucket starts unexpectedly empty.
  useEffect(() => {
    if (
      activeRun !== null &&
      activeRun.session.status === "playing" &&
      activeRun.session.exhausted &&
      !closingStartedRef.current
    ) {
      void finalizeRun(false);
    }
  }, [activeRun, finalizeRun]);

  const handleTimeUp = useCallback(() => {
    void finalizeRun(false);
  }, [finalizeRun]);

  const handleEndEarly = useCallback(() => {
    void finalizeRun(true);
  }, [finalizeRun]);

  const handleBackToStart = useCallback(() => {
    closingStartedRef.current = false;
    setFinishingTransition(false);
    setAnswerErrorCode(null);
    startReset();
    answerReset();
    finishReset();
    commitActiveRun(null);
  }, [answerReset, commitActiveRun, finishReset, startReset]);

  if (activeRun === null) {
    const startErrorCode =
      startMutation.isError && startMutation.error instanceof GamePostError
        ? startMutation.error.code
        : startMutation.isError
          ? ("INTERNAL_ERROR" as const)
          : null;

    return (
      <BlitzStartState
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        statsPending={statsPending}
        stateErrorCode={stateErrorCode}
        isRetryingState={blitzState.isFetching}
        blitzState={blitzState.data}
        fallbackPersonalBest={fallbackPersonalBest}
        fallbackPlays={fallbackPlays}
        startPending={startMutation.isPending}
        startErrorCode={startErrorCode}
        onRetryState={() => void blitzState.refetch()}
        onStart={() => void handleStart()}
      />
    );
  }

  if (activeRun.session.status === "finished") {
    const finishFailure =
      finishMutation.isError && finishMutation.error instanceof GamePostError
        ? { code: finishMutation.error.code }
        : finishMutation.isError
          ? { code: "INTERNAL_ERROR" as const }
          : undefined;
    const finishResult = finishMutation.data ?? null;
    const displayedScore = finishResult?.run.score ?? activeRun.session.score;

    const displayedPersonalBest = signedIn
      ? Math.max(
          activeRun.preRunPersonalBest ?? 0,
          blitzState.data?.personalBestScore ?? 0,
          fallbackPersonalBest,
          finishMutation.isSuccess ? displayedScore : 0,
        )
      : null;

    const isNewPersonalBest =
      signedIn &&
      finishMutation.isSuccess &&
      activeRun.preRunPersonalBest !== null &&
      displayedScore > 0 &&
      displayedScore > activeRun.preRunPersonalBest;

    const hasWeeklyBest =
      (blitzState.data?.weeklyBestScore ?? null) !== null ||
      activeRun.preRunWeeklyBest !== null ||
      finishMutation.isSuccess;
    const displayedWeeklyBest =
      signedIn && hasWeeklyBest
        ? Math.max(
            activeRun.preRunWeeklyBest ?? 0,
            blitzState.data?.weeklyBestScore ?? 0,
            finishMutation.isSuccess ? displayedScore : 0,
          )
        : null;

    const remainingRunsToday =
      blitzState.data?.remainingRunsToday ?? BLITZ_MAX_RUNS_PER_DAY;

    return (
      <BlitzResultState
        run={activeRun.session}
        runKey={`blitz:${activeRun.instanceId}`}
        guestToken={activeRun.guestToken}
        signedIn={signedIn}
        personalBestScore={displayedPersonalBest}
        isNewPersonalBest={isNewPersonalBest}
        weeklyBestScore={displayedWeeklyBest}
        remainingRunsToday={remainingRunsToday}
        currentDisplayName={currentDisplayName}
        finishPending={finishMutation.isPending}
        finishFailure={finishFailure}
        finishResult={finishResult}
        achievementCatalog={me.data?.achievements}
        startPending={startMutation.isPending}
        onRetryFinish={
          finishFailure === undefined || finishMutation.isPending
            ? undefined
            : () =>
                void finishMutateAsync({ runId: activeRun.session.runId }).catch(
                  () => undefined,
                )
        }
        onReplay={() => void handleStart()}
        onBackToStart={handleBackToStart}
      />
    );
  }

  return (
    <BlitzPlayStage
      key={activeRun.instanceId}
      run={activeRun.session}
      answerPending={activeRun.session.pendingQuestionId !== null}
      answerErrorCode={answerErrorCode}
      finishing={finishingTransition}
      onAnswer={handleAnswer}
      onTimeUp={handleTimeUp}
      onEndEarly={handleEndEarly}
    />
  );
}
