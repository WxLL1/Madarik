"use client";

import { useSpeedBlitzController } from "@/lib/speed-blitz/use-speed-blitz-controller";
import { BlitzPlayStage } from "./blitz-play-stage";
import { BlitzResultState } from "./blitz-result-state";
import { BlitzStartState } from "./blitz-start-state";

/**
 * /speed-blitz screen (PRD §5.16). Orchestrates start → 90-second play →
 * end screen with rewards and weekly leaderboard via `useSpeedBlitzController`.
 */
export function SpeedBlitzScreen() {
  const controller = useSpeedBlitzController();
  const { activeRun } = controller;

  if (activeRun === null) {
    return (
      <BlitzStartState
        signedIn={controller.signedIn}
        statsPending={controller.statsPending}
        stateErrorCode={controller.stateErrorCode}
        isRetryingState={controller.isRetryingState}
        blitzState={controller.blitzState}
        fallbackPersonalBest={controller.fallbackPersonalBest}
        fallbackPlays={controller.fallbackPlays}
        startPending={controller.startPending}
        startErrorCode={controller.startErrorCode}
        onRetryState={controller.retryState}
        onStart={controller.handleStart}
      />
    );
  }

  if (activeRun.session.status === "finished") {
    return (
      <BlitzResultState
        run={activeRun.session}
        runKey={`blitz:${activeRun.instanceId}`}
        guestToken={activeRun.guestToken}
        signedIn={controller.signedIn}
        personalBestScore={controller.displayedPersonalBest}
        isNewPersonalBest={controller.isNewPersonalBest}
        weeklyBestScore={controller.displayedWeeklyBest}
        remainingRunsToday={controller.remainingRunsToday}
        finishPending={controller.finishPending}
        finishFailure={controller.finishFailure}
        finishResult={controller.finishResult}
        achievementCatalog={controller.achievementCatalog}
        startPending={controller.startPending}
        onRetryFinish={controller.retryFinish}
        onReplay={controller.handleStart}
        onBackToStart={controller.handleBackToStart}
      />
    );
  }

  return (
    <BlitzPlayStage
      key={activeRun.instanceId}
      run={activeRun.session}
      answerPending={activeRun.session.pendingQuestionId !== null}
      answerErrorCode={controller.answerErrorCode}
      finishing={controller.finishingTransition}
      onAnswer={controller.handleAnswer}
      onTimeUp={controller.handleTimeUp}
      onEndEarly={controller.handleEndEarly}
    />
  );
}
