"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckCircle2Icon, PlayIcon, XCircleIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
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
import type { DailyNBackStage, DailyStageOutcome } from "@/lib/game/daily-bundle";
import {
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  type NBackChoice,
} from "@/lib/game/n-back";
import { useElapsedTimer } from "@/lib/hooks/use-elapsed-timer";

interface NBackRunState {
  readonly phase: "ready" | "playing" | "resolved";
  readonly stepIndex: number;
  readonly responses: readonly (NBackChoice | null)[];
}

export function DailyNBackStageView({
  stage,
  continueLabel,
  onStageComplete,
  onProgressChange,
}: {
  readonly stage: DailyNBackStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
  }) => void;
}) {
  const [run, setRun] = useState<NBackRunState>(() => ({
    phase: "ready",
    stepIndex: 0,
    responses: Array.from({ length: stage.stepCount }, () => null),
  }));
  const { noteInteraction, measureElapsedMs } = useElapsedTimer();
  const resolvedCuePlayedRef = useRef(false);

  useEffect(() => {
    const end = run.phase === "resolved" ? stage.stepCount : run.stepIndex;
    let mistakes = 0;
    for (let index = stage.level; index < end; index += 1) {
      const expected: NBackChoice =
        stage.sequence[index] === stage.sequence[index - stage.level]
          ? "match"
          : "no_match";
      if (run.responses[index] !== expected) {
        mistakes += 1;
      }
    }
    onProgressChange?.({
      mistakes,
      resolved: run.phase === "resolved",
    });
  }, [
    onProgressChange,
    run.phase,
    run.responses,
    run.stepIndex,
    stage.level,
    stage.sequence,
    stage.stepCount,
  ]);

  useEffect(() => {
    if (run.phase !== "playing") {
      return;
    }

    const timer = window.setTimeout(() => {
      setRun((current) => {
        if (current.phase !== "playing") {
          return current;
        }
        if (current.stepIndex + 1 < stage.stepCount) {
          return { ...current, stepIndex: current.stepIndex + 1 };
        }
        return { ...current, phase: "resolved" };
      });
    }, NBACK_STEP_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [run.phase, run.stepIndex, stage.stepCount]);

  const isWarmup = run.stepIndex < stage.level;
  const currentChoice = run.responses[run.stepIndex] ?? null;

  useEffect(() => {
    if (run.phase !== "resolved" || resolvedCuePlayedRef.current) {
      return;
    }
    resolvedCuePlayedRef.current = true;
    const decisions = stage.stepCount - stage.level;
    let correct = 0;
    for (let index = stage.level; index < stage.stepCount; index += 1) {
      const expected: NBackChoice =
        stage.sequence[index] === stage.sequence[index - stage.level]
          ? "match"
          : "no_match";
      if (run.responses[index] === expected) {
        correct += 1;
      }
    }
    const accuracy = Math.round((correct * 100) / Math.max(1, decisions));
    playPuzzleCue(accuracy >= stage.passAccuracy ? "solve" : "mistake");
  }, [
    run.phase,
    run.responses,
    stage.level,
    stage.passAccuracy,
    stage.sequence,
    stage.stepCount,
  ]);

  const choose = useCallback(
    (choice: NBackChoice) => {
      if (isWarmup || currentChoice !== null) {
        return;
      }
      const expected: NBackChoice =
        stage.sequence[run.stepIndex] === stage.sequence[run.stepIndex - stage.level]
          ? "match"
          : "no_match";
      playPuzzleCue(choice === expected ? "nbackCorrect" : "nbackWrong");
      setRun((current) => {
        const nextResponses = [...current.responses];
        nextResponses[current.stepIndex] = choice;
        return { ...current, responses: nextResponses };
      });
    },
    [currentChoice, isWarmup, run.stepIndex, stage.level, stage.sequence],
  );

  useNBackDecisionKeyboard({
    active: run.phase === "playing" && !isWarmup && currentChoice === null,
    onChoose: choose,
  });

  if (run.phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          جولة{" "}
          <bdi className="tabular-nums font-medium text-foreground">
            {stage.level}-Back
          </bdi>{" "}
          من <ArabicCount count={stage.stepCount} unit="step" />: حدّد متى يطابق الحرف
          الظاهر الحرف قبل <ArabicCount count={stage.level} unit="step" oblique />.
          يتطلّب الاجتياز دقّة <bdi className="tabular-nums">{stage.passAccuracy}%</bdi>{" "}
          على الأقل.
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction();
            playPuzzleCue("step");
            setRun((current) => ({ ...current, phase: "playing" }));
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          ابدأ الجولة
        </Button>
      </div>
    );
  }

  if (run.phase === "resolved") {
    const decisions = stage.stepCount - stage.level;
    let correct = 0;
    for (let index = stage.level; index < stage.stepCount; index += 1) {
      const expected: NBackChoice =
        stage.sequence[index] === stage.sequence[index - stage.level]
          ? "match"
          : "no_match";
      if (run.responses[index] === expected) {
        correct += 1;
      }
    }
    const accuracy = Math.round((correct * 100) / Math.max(1, decisions));
    const mistakes = Math.max(0, decisions - correct);
    const passed = accuracy >= stage.passAccuracy;

    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={passed ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {passed ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <XCircleIcon aria-hidden="true" />
          )}
          {passed ? "اجتزت المرحلة بنجاح" : "لم تصل إلى الدقّة المطلوبة"}
        </Badge>
        <p className="text-sm leading-relaxed text-muted-foreground">
          الدقّة المحقّقة:{" "}
          <bdi className="tabular-nums font-semibold text-foreground">{accuracy}%</bdi>{" "}
          (<bdi className="tabular-nums">{correct}</bdi> من{" "}
          <ArabicCount count={decisions} unit="decision" /> — المطلوب{" "}
          <bdi className="tabular-nums">{stage.passAccuracy}%</bdi>).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "n_back",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: measureElapsedMs(),
            })
          }
        >
          {continueLabel}
          <ArrowRightIcon
            data-icon="inline-end"
            className="rtl:-scale-x-100"
            aria-hidden="true"
          />
        </Button>
      </div>
    );
  }

  const currentLetter = stage.sequence[run.stepIndex]!;
  const spokenName = NBACK_SYMBOL_NAMES[currentLetter];
  const expectedChoice: NBackChoice | null = !isWarmup
    ? stage.sequence[run.stepIndex] === stage.sequence[run.stepIndex - stage.level]
      ? "match"
      : "no_match"
    : null;
  const choiceWasCorrect =
    currentChoice !== null && expectedChoice !== null
      ? currentChoice === expectedChoice
      : null;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <bdi className="tabular-nums">{stage.level}-Back</bdi>
        <span>
          الخطوة <bdi className="tabular-nums">{run.stepIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.stepCount}</bdi>
        </span>
      </div>

      <NBackStepProgressBar stepIndex={run.stepIndex} totalSteps={stage.stepCount} />

      <NBackStimulusCard
        stepKey={`daily-nback-${run.stepIndex}`}
        timerKey={`daily-timer-${run.stepIndex}`}
        stepNumber={run.stepIndex + 1}
        symbol={currentLetter}
        compact
      />

      <NBackStepAriaLive
        stepIndex={run.stepIndex}
        totalSteps={stage.stepCount}
        spokenName={spokenName}
        isWarmup={isWarmup}
      />

      <div className="flex min-h-12 flex-col items-center justify-center gap-2 text-center">
        {isWarmup ? (
          <p className="text-sm text-muted-foreground">
            احفظ الحرف… تبدأ المقارنة بعد{" "}
            <ArabicCount count={stage.level - run.stepIndex} unit="step" oblique />.
          </p>
        ) : (
          <NBackComparisonQuestion level={stage.level} />
        )}

        {choiceWasCorrect !== null && (
          <NBackAnswerFeedbackBadge isCorrect={choiceWasCorrect} />
        )}
      </div>

      {!isWarmup && (
        <NBackDecisionButtons
          currentChoice={currentChoice}
          disabled={currentChoice !== null}
          onChoose={choose}
        />
      )}
    </div>
  );
}
