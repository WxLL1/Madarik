"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { GamePostError } from "@/lib/api/game-post";
import { getReverseRecallProgress } from "@/lib/api/me";
import {
  appendReverseRecallDigit,
  backspaceReverseRecallDigit,
  clearReverseRecallInput,
  createReverseRecallSession,
  hideReverseRecallSequence,
  submitReverseRecallInput,
  summarizeReverseRecallSession,
  toReverseRecallFinishPayload,
  type ReverseRecallDigit,
  type ReverseRecallGameState,
} from "@/lib/game/reverse-recall";
import { MeFetchError } from "@/lib/hooks/fetch-me";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { useReverseRecallFinish } from "@/lib/hooks/use-reverse-recall-finish";
import { ReverseRecallPlayStage } from "./reverse-recall-play-stage";
import { ReverseRecallResultState } from "./reverse-recall-result-state";
import { ReverseRecallStartState } from "./reverse-recall-start-state";

interface ActiveReverseRecallRun {
  readonly id: number;
  readonly state: ReverseRecallGameState;
  readonly preSessionBestLength: number | null;
}

/**
 * /reverse-recall screen (PRD §5.15). Pure sequence generation, display
 * window calculations, keypad buffer, and reverse verification live in
 * lib/game/reverse-recall. Signed-in sessions record once on game over via
 * POST /api/games/reverse-recall/finish; guests play instantly with zero
 * persistence.
 */
export function ReverseRecallScreen() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = me.data?.profile.displayName ?? user?.name ?? null;
  const finish = useReverseRecallFinish();

  const progress = signedIn ? getReverseRecallProgress(me.data) : undefined;
  const bestLength = progress?.bestLength ?? 0;
  const plays = progress?.plays ?? 0;

  const statsPending = sessionPending || (signedIn && me.isPending);
  const statsErrorCode =
    signedIn && me.isError
      ? me.error instanceof MeFetchError
        ? me.error.code
        : ("INTERNAL_ERROR" as const)
      : null;

  const [activeRun, setActiveRun] = useState<ActiveReverseRecallRun | null>(null);
  const nextRunIdRef = useRef(1);
  const submittedRunIdRef = useRef<number | null>(null);

  const finishReset = finish.reset;
  const finishMutate = finish.mutate;

  const startSession = useCallback(
    (baselineBestLength?: number | null) => {
      const runId = nextRunIdRef.current;
      nextRunIdRef.current += 1;

      finishReset();
      submittedRunIdRef.current = null;
      setActiveRun({
        id: runId,
        state: createReverseRecallSession(),
        preSessionBestLength:
          baselineBestLength !== undefined
            ? baselineBestLength
            : signedIn && me.data !== undefined
              ? bestLength
              : null,
      });
    },
    [bestLength, finishReset, me.data, signedIn],
  );

  const handleHideSequence = useCallback(() => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: hideReverseRecallSequence(current.state) },
    );
  }, []);

  const handleDigit = useCallback((digit: ReverseRecallDigit) => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: appendReverseRecallDigit(current.state, digit) },
    );
  }, []);

  const handleBackspace = useCallback(() => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: backspaceReverseRecallDigit(current.state) },
    );
  }, []);

  const handleClear = useCallback(() => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: clearReverseRecallInput(current.state) },
    );
  }, []);

  const handleSubmit = useCallback(() => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: submitReverseRecallInput(current.state) },
    );
  }, []);

  const handleExitToStart = useCallback(() => {
    finishReset();
    setActiveRun(null);
  }, [finishReset]);

  useEffect(() => {
    if (
      !signedIn ||
      activeRun === null ||
      activeRun.state.status !== "game_over" ||
      submittedRunIdRef.current === activeRun.id
    ) {
      return;
    }

    const payload = toReverseRecallFinishPayload(activeRun.state);
    if (payload === null) {
      submittedRunIdRef.current = activeRun.id;
      return;
    }

    submittedRunIdRef.current = activeRun.id;
    finishMutate(payload);
  }, [activeRun, finishMutate, signedIn]);

  if (activeRun === null) {
    return (
      <ReverseRecallStartState
        bestLength={bestLength}
        plays={plays}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        statsPending={statsPending}
        statsErrorCode={statsErrorCode}
        isRetryingStats={me.isFetching}
        onRetryStats={() => void me.refetch()}
        onStart={() => startSession()}
      />
    );
  }

  if (activeRun.state.status === "game_over") {
    const summary = summarizeReverseRecallSession(activeRun.state);
    const finishPayload = toReverseRecallFinishPayload(activeRun.state);
    const finishFailure =
      finish.isError && finish.error instanceof GamePostError
        ? { code: finish.error.code }
        : undefined;
    const isNewBest =
      signedIn &&
      finish.isSuccess &&
      activeRun.preSessionBestLength !== null &&
      summary.bestLength > activeRun.preSessionBestLength;
    const displayedBestLength = signedIn
      ? Math.max(bestLength, finish.isSuccess ? summary.bestLength : 0)
      : null;

    return (
      <ReverseRecallResultState
        summary={summary}
        lastRound={activeRun.state.lastRound}
        personalBestLength={displayedBestLength}
        isNewBest={isNewBest}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        finishPending={finish.isPending}
        finishFailure={finishFailure}
        resultSummary={finish.data ?? null}
        achievementCatalog={me.data?.achievements}
        onRetryFinish={
          finishFailure === undefined || finish.isPending || finishPayload === null
            ? undefined
            : () => finish.mutate(finishPayload)
        }
        onReplay={() =>
          startSession(
            signedIn
              ? Math.max(
                  activeRun.preSessionBestLength ?? 0,
                  finish.isSuccess ? summary.bestLength : 0,
                  bestLength,
                )
              : null,
          )
        }
        onBackToStart={handleExitToStart}
      />
    );
  }

  return (
    <ReverseRecallPlayStage
      sessionId={activeRun.id}
      game={activeRun.state}
      personalBestLength={signedIn ? bestLength : 0}
      onHideSequence={handleHideSequence}
      onDigit={handleDigit}
      onBackspace={handleBackspace}
      onClear={handleClear}
      onSubmit={handleSubmit}
      onExit={handleExitToStart}
    />
  );
}
