"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { GamePostError } from "@/lib/api/game-post";
import {
  advanceNBackStep,
  createNBackSession,
  evaluateNBackPromotion,
  isNBackLevelUnlocked,
  submitNBackDecision,
  summarizeNBackSession,
  toNBackFinishPayload,
  type NBackChoice,
  type NBackLevel,
  type NBackSessionState,
} from "@/lib/game/n-back";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { NBACK_PROMOTION_SESSIONS } from "@/lib/progression/adaptive";
import { NBackStateFetchError } from "@/lib/n-back/fetch-nback-state";
import { useNBackFinish } from "@/lib/n-back/use-nback-finish";
import { useNBackState } from "@/lib/n-back/use-nback-state";
import { NBackPlayStage } from "./nback-play-stage";
import { NBackResultState } from "./nback-result-state";
import { NBackStartState } from "./nback-start-state";

interface ActiveNBackRun {
  readonly id: number;
  readonly state: NBackSessionState;
  readonly preSessionUnlockedLevel: NBackLevel;
  readonly preSessionQualifyingSessions: number | null;
}

/**
 * /n-back screen (PRD §5.14). Pure sequence generation, per-step locking, and
 * accuracy math live in lib/game/n-back. Signed-in sessions record through
 * POST /api/games/n-back/finish and reflect server 2→3 promotion; guests play
 * 2-Back instantly without persistence.
 */
export function NBackScreen() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = me.data?.profile.displayName ?? user?.name ?? null;
  const nBackState = useNBackState();
  const finish = useNBackFinish();

  const unlockedLevel: NBackLevel = signedIn
    ? (nBackState.data?.unlockedLevel ?? 2)
    : 2;
  const qualifyingSessions = nBackState.data?.qualifyingTwoBackSessions ?? 0;
  const sessionsRemainingToPromote =
    nBackState.data?.sessionsRemainingToPromote ?? NBACK_PROMOTION_SESSIONS;
  const plays = nBackState.data?.plays ?? 0;
  const bestScore = nBackState.data?.bestScore ?? 0;

  const statsPending = sessionPending || (signedIn && nBackState.isPending);
  const stateErrorCode =
    signedIn && nBackState.isError
      ? nBackState.error instanceof NBackStateFetchError
        ? nBackState.error.code
        : ("INTERNAL_ERROR" as const)
      : null;

  const [selectedLevel, setSelectedLevel] = useState<NBackLevel>(2);
  const [activeRun, setActiveRun] = useState<ActiveNBackRun | null>(null);
  const nextRunIdRef = useRef(1);
  const submittedRunIdRef = useRef<number | null>(null);

  const effectiveSelectedLevel: NBackLevel = isNBackLevelUnlocked(
    selectedLevel,
    unlockedLevel,
  )
    ? selectedLevel
    : 2;

  const finishReset = finish.reset;
  const finishMutate = finish.mutate;

  const startSession = useCallback(
    (level: NBackLevel) => {
      const targetLevel = isNBackLevelUnlocked(level, unlockedLevel) ? level : 2;
      const runId = nextRunIdRef.current;
      nextRunIdRef.current += 1;

      finishReset();
      submittedRunIdRef.current = null;
      setSelectedLevel(targetLevel);
      setActiveRun({
        id: runId,
        state: createNBackSession(targetLevel),
        preSessionUnlockedLevel: unlockedLevel,
        preSessionQualifyingSessions:
          signedIn && nBackState.data !== undefined
            ? nBackState.data.qualifyingTwoBackSessions
            : null,
      });
    },
    [finishReset, nBackState.data, signedIn, unlockedLevel],
  );

  const handleDecision = useCallback((choice: NBackChoice) => {
    setActiveRun((current) =>
      current === null
        ? null
        : { ...current, state: submitNBackDecision(current.state, choice) },
    );
  }, []);

  const handleAdvanceStep = useCallback(() => {
    setActiveRun((current) =>
      current === null ? null : { ...current, state: advanceNBackStep(current.state) },
    );
  }, []);

  const handleExitToStart = useCallback(() => {
    finishReset();
    setActiveRun(null);
  }, [finishReset]);

  // Record a finished signed-in session exactly once when ≥ 1 decision was made.
  useEffect(() => {
    if (
      !signedIn ||
      activeRun === null ||
      activeRun.state.status !== "finished" ||
      submittedRunIdRef.current === activeRun.id
    ) {
      return;
    }

    const payload = toNBackFinishPayload(activeRun.state);
    if (payload === null) {
      submittedRunIdRef.current = activeRun.id;
      return;
    }

    submittedRunIdRef.current = activeRun.id;
    finishMutate(payload);
  }, [activeRun, finishMutate, signedIn]);

  if (activeRun === null) {
    return (
      <NBackStartState
        selectedLevel={effectiveSelectedLevel}
        unlockedLevel={unlockedLevel}
        sessionsRemainingToPromote={sessionsRemainingToPromote}
        plays={plays}
        bestScore={bestScore}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        statsPending={statsPending}
        stateErrorCode={stateErrorCode}
        isRetryingState={nBackState.isFetching}
        onRetryState={() => void nBackState.refetch()}
        onSelectLevel={setSelectedLevel}
        onStart={() => startSession(effectiveSelectedLevel)}
      />
    );
  }

  if (activeRun.state.status === "finished") {
    const summary = summarizeNBackSession(activeRun.state);
    const finishPayload = toNBackFinishPayload(activeRun.state);
    const finishFailure =
      finish.isError && finish.error instanceof GamePostError
        ? { code: finish.error.code }
        : undefined;

    const promotion =
      signedIn && finish.isSuccess && activeRun.preSessionQualifyingSessions !== null
        ? evaluateNBackPromotion({
            currentUnlockedLevel: activeRun.preSessionUnlockedLevel,
            qualifyingTwoBackSessions: activeRun.preSessionQualifyingSessions,
            session: summary,
          })
        : signedIn && finish.isSuccess && nBackState.data !== undefined
          ? evaluateNBackPromotion({
              currentUnlockedLevel: nBackState.data.unlockedLevel,
              qualifyingTwoBackSessions: nBackState.data.qualifyingTwoBackSessions,
            })
          : null;

    return (
      <NBackResultState
        summary={summary}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        finishPending={finish.isPending}
        finishFailure={finishFailure}
        resultSummary={finish.data ?? null}
        promotion={promotion}
        achievementCatalog={me.data?.achievements}
        onRetryFinish={
          finishFailure === undefined || finish.isPending || finishPayload === null
            ? undefined
            : () => finish.mutate(finishPayload)
        }
        onReplay={(level) => {
          const nextUnlocked = promotion?.unlockedLevel ?? unlockedLevel;
          const target = isNBackLevelUnlocked(level, nextUnlocked) ? level : 2;
          const runId = nextRunIdRef.current;
          nextRunIdRef.current += 1;

          finish.reset();
          submittedRunIdRef.current = null;
          setSelectedLevel(target);
          setActiveRun({
            id: runId,
            state: createNBackSession(target),
            preSessionUnlockedLevel: nextUnlocked,
            preSessionQualifyingSessions:
              signedIn && promotion !== null
                ? promotion.qualifyingSessions
                : signedIn && nBackState.data !== undefined
                  ? qualifyingSessions
                  : null,
          });
        }}
        onBackToStart={handleExitToStart}
      />
    );
  }

  return (
    <NBackPlayStage
      sessionId={activeRun.id}
      session={activeRun.state}
      onDecision={handleDecision}
      onAdvanceStep={handleAdvanceStep}
      onExit={handleExitToStart}
    />
  );
}
