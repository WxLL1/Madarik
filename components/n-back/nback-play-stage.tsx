"use client";

import { useCallback, useEffect } from "react";

import {
  NBackAnswerFeedbackBadge,
  NBackComparisonQuestion,
  NBackDecisionButtons,
  NBackStepAriaLive,
  NBackStepProgressBar,
  NBackStimulusCard,
  useNBackDecisionKeyboard,
} from "@/components/n-back/nback-play-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import {
  canRespondToCurrentNBackStep,
  getCurrentNBackSymbol,
  isNBackDecisionStep,
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  type NBackChoice,
  type NBackSessionState,
} from "@/lib/game/n-back";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { NBackSurface } from "./nback-surface";

interface NBackPlayStageProps {
  readonly sessionId: number;
  readonly session: NBackSessionState;
  readonly onDecision: (choice: NBackChoice) => void;
  readonly onAdvanceStep: () => void;
  readonly onExit: () => void;
}

/**
 * Active 24-step N-Back session loop (PRD §5.14). The 2-second cadence is
 * keyed exclusively on (sessionId, currentStep, status) so answering mid-step
 * locks the current step immediately without cutting short or restarting the
 * presentation window.
 */
export function NBackPlayStage({
  sessionId,
  session,
  onDecision,
  onAdvanceStep,
  onExit,
}: NBackPlayStageProps) {
  const totalSteps = session.sequence.length;
  const currentSymbol = getCurrentNBackSymbol(session);
  const spokenName = currentSymbol !== null ? NBACK_SYMBOL_NAMES[currentSymbol] : "";
  const isDecisionStep = isNBackDecisionStep(
    session.currentStep,
    session.level,
    totalSteps,
  );
  const canRespond = canRespondToCurrentNBackStep(session);
  const currentResponse = session.responses[session.currentStep] ?? null;
  const headingRef = useFocusOnTransition(true, sessionId);

  const handleDecisionChoice = useCallback(
    (choice: NBackChoice) => {
      if (!canRespond) {
        return;
      }
      const expected: NBackChoice =
        session.sequence[session.currentStep] ===
        session.sequence[session.currentStep - session.level]
          ? "match"
          : "no_match";
      playPuzzleCue(choice === expected ? "nbackCorrect" : "nbackWrong");
      onDecision(choice);
    },
    [canRespond, onDecision, session.currentStep, session.level, session.sequence],
  );

  useEffect(() => {
    if (session.status !== "playing") {
      return;
    }
    const timer = window.setTimeout(onAdvanceStep, NBACK_STEP_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [session.status, session.currentStep, sessionId, onAdvanceStep]);

  useNBackDecisionKeyboard({
    active: canRespond,
    onChoose: handleDecisionChoice,
  });

  const answeredCount = session.responses.filter((item) => item !== null).length;

  return (
    <NBackSurface aria-label="جلسة N-Back">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-bold leading-snug outline-none"
          >
            <bdi>N-Back</bdi>
          </h1>
          <Badge variant="secondary" className="tabular-nums">
            <bdi>{session.level}-Back</bdi>
          </Badge>
          <p className="text-sm font-medium leading-relaxed text-foreground">
            الخطوة <bdi className="tabular-nums">{session.currentStep + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{totalSteps}</bdi>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            الإجابات: <bdi className="tabular-nums">{answeredCount}</bdi>
          </p>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-11 px-3"
            onClick={onExit}
          >
            إنهاء
          </Button>
        </div>
      </div>

      <NBackStepProgressBar stepIndex={session.currentStep} totalSteps={totalSteps} />

      <NBackStimulusCard
        stepKey={`${sessionId}-${session.currentStep}`}
        timerKey={`timer-${sessionId}-${session.currentStep}`}
        stepNumber={session.currentStep + 1}
        symbol={currentSymbol}
      />

      <NBackStepAriaLive
        stepIndex={session.currentStep}
        totalSteps={totalSteps}
        spokenName={spokenName}
        isWarmup={!isDecisionStep}
      />

      <div className="flex min-h-12 flex-col items-center justify-center gap-2 text-center">
        {!isDecisionStep ? (
          <p className="text-sm font-medium leading-relaxed text-muted-foreground">
            خطوة تهيئة (<bdi className="tabular-nums">{session.currentStep + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{session.level}</bdi>): راقب الحرف واحفظه.
          </p>
        ) : (
          <NBackComparisonQuestion level={session.level} />
        )}

        {currentResponse !== null ? (
          <NBackAnswerFeedbackBadge isCorrect={currentResponse.isCorrect} />
        ) : isDecisionStep ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            اختر قبل انتهاء الوقت.
          </p>
        ) : null}
      </div>

      <NBackDecisionButtons
        currentChoice={currentResponse?.choice ?? null}
        disabled={!canRespond}
        showIcons
        onChoose={handleDecisionChoice}
      />
    </NBackSurface>
  );
}
