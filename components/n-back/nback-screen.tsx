"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError, getGamePostMessage } from "@/lib/api/game-post";
import { startClientGameSession } from "@/lib/api/start-game-session";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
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
import { requestGuestStartToken } from "@/lib/hooks/use-guest-claim-flow";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { NBACK_PROMOTION_SESSIONS } from "@/lib/progression/adaptive";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { NBackStateFetchError } from "@/lib/n-back/fetch-nback-state";
import { useNBackFinish } from "@/lib/n-back/use-nback-finish";
import { useNBackState } from "@/lib/n-back/use-nback-state";
import { NBackPlayStage } from "./nback-play-stage";
import { NBackResultState } from "./nback-result-state";
import { NBackStartState } from "./nback-start-state";

interface ActiveNBackRun {
  readonly id: number;
  readonly state: NBackSessionState;
  readonly sessionToken: string | null;
  readonly guestStartToken: string | null;
  readonly preSessionUnlockedLevel: NBackLevel;
  readonly preSessionQualifyingSessions: number | null;
  readonly preSessionBestScore: number;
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
  const [startingSession, setStartingSession] = useState(false);
  const [startErrorMessage, setStartErrorMessage] = useState<string | null>(null);
  const startingRef = useRef(false);
  const nextRunIdRef = useRef(1);
  const finishedTrackedRunIdRef = useRef<number | null>(null);

  const effectiveSelectedLevel: NBackLevel = isNBackLevelUnlocked(
    selectedLevel,
    unlockedLevel,
  )
    ? selectedLevel
    : 2;

  const finishReset = finish.reset;
  const finishMutate = finish.mutate;

  const startSession = useCallback(
    async (
      level: NBackLevel,
      baselineUnlockedLevel: NBackLevel = unlockedLevel,
      baselineQualifyingSessions: number | null = signedIn &&
      nBackState.data !== undefined
        ? nBackState.data.qualifyingTwoBackSessions
        : null,
      isReplay = false,
    ) => {
      if (startingRef.current) {
        return;
      }

      setStartErrorMessage(null);
      let sessionToken: string | null = null;
      if (signedIn) {
        startingRef.current = true;
        setStartingSession(true);
        try {
          sessionToken = await startClientGameSession("n_back");
        } catch (error) {
          const message =
            error instanceof GamePostError
              ? getGamePostMessage(error.code)
              : getGamePostMessage("INTERNAL_ERROR");
          if (isReplay) {
            toast.error(message);
          } else {
            setStartErrorMessage(message);
          }
          return;
        } finally {
          startingRef.current = false;
          setStartingSession(false);
        }
      }

      const targetLevel = isNBackLevelUnlocked(level, baselineUnlockedLevel)
        ? level
        : 2;
      const runId = nextRunIdRef.current;
      nextRunIdRef.current += 1;

      trackGameStarted({
        game: "n_back",
        signedIn,
        mode: `${targetLevel}-back`,
      });

      finishReset();
      finishedTrackedRunIdRef.current = null;
      setSelectedLevel(targetLevel);
      playPuzzleCue("step");
      setActiveRun({
        id: runId,
        state: createNBackSession(targetLevel),
        sessionToken,
        guestStartToken: null,
        preSessionUnlockedLevel: baselineUnlockedLevel,
        preSessionQualifyingSessions: baselineQualifyingSessions,
        preSessionBestScore: bestScore,
      });

      if (!signedIn) {
        void requestGuestStartToken({ game: "n_back" }).then((token) => {
          if (token === null) {
            return;
          }
          setActiveRun((current) =>
            current !== null && current.id === runId
              ? { ...current, guestStartToken: token }
              : current,
          );
        });
      }
    },
    [bestScore, finishReset, nBackState.data, signedIn, unlockedLevel],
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

  // Record & track finished session exactly once when finished.
  useEffect(() => {
    if (
      activeRun === null ||
      activeRun.state.status !== "finished" ||
      finishedTrackedRunIdRef.current === activeRun.id
    ) {
      return;
    }

    finishedTrackedRunIdRef.current = activeRun.id;
    const summary = summarizeNBackSession(activeRun.state);
    const payload = toNBackFinishPayload(activeRun.state);

    if (summary.canRecordResult) {
      playPuzzleCue(summary.accuracy >= 80 ? "win" : "solve");
    } else {
      playPuzzleCue("mistake");
    }

    trackGameFinished({
      game: "n_back",
      signedIn,
      result: "completed",
      score: Math.round(summary.accuracy),
      mode: `${summary.level}-back`,
    });
    markPwaGameCompleted();

    if (signedIn && activeRun.sessionToken !== null && payload !== null) {
      finishMutate({ ...payload, session_token: activeRun.sessionToken });
    }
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
        statsPending={statsPending}
        stateErrorCode={stateErrorCode}
        isRetryingState={nBackState.isFetching}
        starting={startingSession}
        startErrorMessage={startErrorMessage}
        onRetryState={() => void nBackState.refetch()}
        onSelectLevel={setSelectedLevel}
        onStart={() => void startSession(effectiveSelectedLevel)}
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

    const isNewBest =
      signedIn &&
      finish.isSuccess &&
      summary.canRecordResult &&
      Math.round(summary.accuracy) > activeRun.preSessionBestScore;

    return (
      <NBackResultState
        summary={summary}
        runKey={`nback:${activeRun.id}`}
        guestStartToken={activeRun.guestStartToken}
        finishPayload={finishPayload}
        signedIn={signedIn}
        finishPending={finish.isPending}
        finishFailure={finishFailure}
        resultSummary={finish.data ?? null}
        promotion={promotion}
        isNewBest={isNewBest}
        achievementCatalog={me.data?.achievements}
        onRetryFinish={
          finishFailure === undefined ||
          finish.isPending ||
          finishPayload === null ||
          activeRun.sessionToken === null
            ? undefined
            : () =>
                finish.mutate({
                  ...finishPayload,
                  session_token: activeRun.sessionToken!,
                })
        }
        onReplay={(level) => {
          const nextUnlocked = promotion?.unlockedLevel ?? unlockedLevel;
          const nextQualifying =
            signedIn && promotion !== null
              ? promotion.qualifyingSessions
              : signedIn && nBackState.data !== undefined
                ? qualifyingSessions
                : null;
          void startSession(level, nextUnlocked, nextQualifying, true);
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
