"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckCircle2Icon, PlayIcon, XCircleIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DailyNBackStage, DailyStageOutcome } from "@/lib/game/daily-bundle";
import {
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  type NBackChoice,
} from "@/lib/game/n-back";
import { measureElapsedMs, noteInteraction } from "./stage-timing";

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
  const startedAtRef = useRef<number | null>(null);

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

  const choose = useCallback(
    (choice: NBackChoice) => {
      if (isWarmup || currentChoice !== null) {
        return;
      }
      setRun((current) => {
        const nextResponses = [...current.responses];
        nextResponses[current.stepIndex] = choice;
        return { ...current, responses: nextResponses };
      });
    },
    [currentChoice, isWarmup],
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

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <bdi className="tabular-nums">{stage.level}-Back</bdi>
        <span>
          الخطوة <bdi className="tabular-nums">{run.stepIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.stepCount}</bdi>
        </span>
      </div>

      <div className="mx-auto flex size-36 items-center justify-center rounded-2xl border bg-card shadow-xs sm:size-44">
        <span className="text-6xl font-bold leading-none text-foreground sm:text-7xl">
          {currentLetter}
        </span>
        <span className="sr-only">{NBACK_SYMBOL_NAMES[currentLetter]}</span>
      </div>

      {isWarmup ? (
        <p className="text-center text-sm text-muted-foreground" aria-live="polite">
          احفظ الحرف… تبدأ المقارنة بعد{" "}
          <ArabicCount count={stage.level - run.stepIndex} unit="step" oblique />.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            className="h-12 justify-center px-4 sm:justify-between"
            onClick={() => choose("match")}
          >
            <span>تطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">1</bdi>
            </kbd>
          </Button>
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "no_match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            className="h-12 justify-center px-4 sm:justify-between"
            onClick={() => choose("no_match")}
          >
            <span>لا تطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">2</bdi>
            </kbd>
          </Button>
        </div>
      )}
    </div>
  );
}
