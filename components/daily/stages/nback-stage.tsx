"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckCircle2Icon, PlayIcon, XCircleIcon } from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import { ArabicCount } from "@/components/arabic-count";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import type { DailyNBackStage, DailyStageOutcome } from "@/lib/game/daily-bundle";
import {
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  type NBackChoice,
} from "@/lib/game/n-back";
import { measureElapsedMs, noteInteraction } from "./stage-timing";

const STIMULUS_EASE = [0.23, 1, 0.32, 1] as const;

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
  const reducedMotion = useReducedMotion() === true;
  const [run, setRun] = useState<NBackRunState>(() => ({
    phase: "ready",
    stepIndex: 0,
    responses: Array.from({ length: stage.stepCount }, () => null),
  }));
  const startedAtRef = useRef<number | null>(null);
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

  useEffect(() => {
    if (run.phase !== "playing" || isWarmup || currentChoice !== null) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "1") {
        event.preventDefault();
        choose("match");
      } else if (event.key === "2") {
        event.preventDefault();
        choose("no_match");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [choose, currentChoice, isWarmup, run.phase]);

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
            noteInteraction(startedAtRef);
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
              timeMs: measureElapsedMs(startedAtRef),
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
  const stepRatio = Math.min(1, (run.stepIndex + 1) / stage.stepCount);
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

      {/* Session progress strip: transform-only scaleX from the start edge in RTL. */}
      <div
        aria-hidden="true"
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full w-full origin-left bg-primary/45 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none rtl:origin-right"
          style={{ transform: `scaleX(${stepRatio})` }}
        />
      </div>

      {/* Stimulus card with GPU-only step transition and 2-second countdown bar. */}
      <LazyMotion features={domAnimation}>
        <div className="relative flex min-h-40 flex-col items-center justify-center overflow-hidden rounded-xl border bg-card px-6 py-7">
          <span className="absolute top-3 start-3 text-xs leading-relaxed text-muted-foreground">
            <bdi className="tabular-nums">#{run.stepIndex + 1}</bdi>
          </span>

          <m.div
            key={`daily-nback-${run.stepIndex}`}
            initial={
              reducedMotion
                ? { opacity: 0.6 }
                : { opacity: 0, transform: "scale(0.96)" }
            }
            animate={
              reducedMotion ? { opacity: 1 } : { opacity: 1, transform: "scale(1)" }
            }
            transition={
              reducedMotion
                ? { duration: 0.1 }
                : { duration: 0.15, ease: STIMULUS_EASE }
            }
            className="flex flex-col items-center justify-center"
          >
            <span
              aria-hidden="true"
              className="text-6xl font-bold leading-snug text-foreground select-none sm:text-7xl"
            >
              {currentLetter}
            </span>
          </m.div>

          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden bg-muted/60"
          >
            {reducedMotion ? (
              <div className="h-full w-full bg-primary/40" />
            ) : (
              <>
                <m.div
                  key={`daily-timer-${run.stepIndex}`}
                  initial={{ transform: "scaleX(1)" }}
                  animate={{ transform: "scaleX(0)" }}
                  transition={{
                    duration: NBACK_STEP_DURATION_MS / 1000,
                    ease: "linear",
                  }}
                  className="h-full w-full origin-center bg-primary motion-reduce:hidden"
                />
                <div className="hidden h-full w-full bg-primary/40 motion-reduce:block" />
              </>
            )}
          </div>
        </div>
      </LazyMotion>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        الخطوة {run.stepIndex + 1} من {stage.stepCount}: حرف {spokenName}
        {isWarmup ? "، خطوة تهيئة" : ""}
      </p>

      <div className="flex min-h-12 flex-col items-center justify-center gap-2 text-center">
        {isWarmup ? (
          <p className="text-sm text-muted-foreground">
            احفظ الحرف… تبدأ المقارنة بعد{" "}
            <ArabicCount count={stage.level - run.stepIndex} unit="step" oblique />.
          </p>
        ) : (
          <p className="text-sm font-medium leading-relaxed text-foreground">
            هل يطابق الحرف الحالي الحرف قبل{" "}
            {stage.level === 2 ? (
              "خطوتين؟"
            ) : (
              <>
                <bdi className="tabular-nums">3</bdi> خطوات؟
              </>
            )}
          </p>
        )}

        {choiceWasCorrect !== null && (
          <p
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium leading-relaxed",
              choiceWasCorrect
                ? "border-primary/30 bg-primary/10 text-foreground"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {choiceWasCorrect ? (
              <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
            ) : (
              <XCircleIcon className="size-3.5" aria-hidden="true" />
            )}
            {choiceWasCorrect ? "إجابة صحيحة" : "إجابة غير صحيحة"}
          </p>
        )}
      </div>

      {!isWarmup && (
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            aria-pressed={currentChoice === "match"}
            className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
            onClick={() => choose("match")}
          >
            <span>متطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">1</bdi>
            </kbd>
          </Button>
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "no_match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            aria-pressed={currentChoice === "no_match"}
            className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
            onClick={() => choose("no_match")}
          >
            <span>غير متطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">2</bdi>
            </kbd>
          </Button>
        </div>
      )}
    </div>
  );
}
