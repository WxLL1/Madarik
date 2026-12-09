"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError, getGamePostMessage } from "@/lib/api/game-post";
import { getReverseRecallProgress } from "@/lib/api/me";
import { startClientGameSession } from "@/lib/api/start-game-session";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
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
import { requestGuestStartToken } from "@/lib/hooks/use-guest-claim-flow";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { useReverseRecallFinish } from "@/lib/hooks/use-reverse-recall-finish";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { ReverseRecallPlayStage } from "./reverse-recall-play-stage";
import { ReverseRecallResultState } from "./reverse-recall-result-state";
import { ReverseRecallStartState } from "./reverse-recall-start-state";

interface ActiveReverseRecallRun {
  readonly id: number;
  readonly state: ReverseRecallGameState;
  readonly sessionToken: string | null;
  readonly guestStartToken: string | null;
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
  const [startingSession, setStartingSession] = useState(false);
  const [startErrorMessage, setStartErrorMessage] = useState<string | null>(null);
  const startingRef = useRef(false);
  const nextRunIdRef = useRef(1);
  const finishedTrackedRunIdRef = useRef<number | null>(null);

  const finishReset = finish.reset;
  const finishMutate = finish.mutate;

  const startSession = useCallback(
    async (baselineBestLength?: number | null, isReplay = false) => {
      if (startingRef.current) {
        return;
      }

      setStartErrorMessage(null);
      let sessionToken: string | null = null;
      if (signedIn) {
        startingRef.current = true;
        setStartingSession(true);
        try {
          sessionToken = await startClientGameSession("reverse_recall");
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

      const runId = nextRunIdRef.current;
      nextRunIdRef.current += 1;

      trackGameStarted({ game: "reverse_recall", signedIn });

      finishReset();
      finishedTrackedRunIdRef.current = null;
      playPuzzleCue("step");
      setActiveRun({
        id: runId,
        state: createReverseRecallSession(),
        sessionToken,
        guestStartToken: null,
        preSessionBestLength:
          baselineBestLength !== undefined
            ? baselineBestLength
            : signedIn && me.data !== undefined
              ? bestLength
              : null,
      });

      if (!signedIn) {
        void requestGuestStartToken({ game: "reverse_recall" }).then((token) => {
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
    if (activeRun === null || activeRun.state.status !== "playing") {
      return;
    }
    const next = submitReverseRecallInput(activeRun.state);
    if (next.status === "game_over") {
      playPuzzleCue("mistake");
    } else if (next.lastRound?.correct) {
      playPuzzleCue("solve");
    } else if (next.lives < activeRun.state.lives) {
      playPuzzleCue("lifeLoss");
    }
    setActiveRun((current) =>
      current === null || current.id !== activeRun.id
        ? current
        : { ...current, state: next },
    );
  }, [activeRun]);

  const handleExitToStart = useCallback(() => {
    finishReset();
    setActiveRun(null);
  }, [finishReset]);

  useEffect(() => {
    if (
      activeRun === null ||
      activeRun.state.status !== "game_over" ||
      finishedTrackedRunIdRef.current === activeRun.id
    ) {
      return;
    }

    finishedTrackedRunIdRef.current = activeRun.id;
    const summary = summarizeReverseRecallSession(activeRun.state);
    const payload = toReverseRecallFinishPayload(activeRun.state);

    trackGameFinished({
      game: "reverse_recall",
      signedIn,
      result: "completed",
      score: summary.bestLength,
    });
    markPwaGameCompleted();

    if (signedIn && activeRun.sessionToken !== null && payload !== null) {
      finishMutate({ ...payload, session_token: activeRun.sessionToken });
    }
  }, [activeRun, finishMutate, signedIn]);

  if (activeRun === null) {
    return (
      <ReverseRecallStartState
        bestLength={bestLength}
        plays={plays}
        signedIn={signedIn}
        statsPending={statsPending}
        statsErrorCode={statsErrorCode}
        isRetryingStats={me.isFetching}
        starting={startingSession}
        startErrorMessage={startErrorMessage}
        onRetryStats={() => void me.refetch()}
        onStart={() => void startSession()}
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
        runKey={`reverse:${activeRun.id}`}
        guestStartToken={activeRun.guestStartToken}
        finishPayload={finishPayload}
        lastRound={activeRun.state.lastRound}
        personalBestLength={displayedBestLength}
        isNewBest={isNewBest}
        signedIn={signedIn}
        finishPending={finish.isPending}
        finishFailure={finishFailure}
        resultSummary={finish.data ?? null}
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
        onReplay={() =>
          void startSession(
            signedIn
              ? Math.max(
                  activeRun.preSessionBestLength ?? 0,
                  finish.isSuccess ? summary.bestLength : 0,
                  bestLength,
                )
              : null,
            true,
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
