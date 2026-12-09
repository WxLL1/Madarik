"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  DeleteIcon,
  EyeOffIcon,
  PlayIcon,
  TriangleAlertIcon,
  XCircleIcon,
} from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import type {
  DailyReverseRecallStage,
  DailyStageOutcome,
} from "@/lib/game/daily-bundle";
import {
  getReverseRecallDisplayMs,
  isReverseRecallMatch,
  REVERSE_RECALL_DIGITS,
  type ReverseRecallDigit,
} from "@/lib/game/reverse-recall";
import { measureElapsedMs, noteInteraction } from "./stage-timing";

export function DailyReverseRecallStageView({
  stage,
  continueLabel,
  onStageComplete,
  onProgressChange,
}: {
  readonly stage: DailyReverseRecallStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
  }) => void;
}) {
  const reducedMotion = useReducedMotion() === true;
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [phase, setPhase] = useState<"ready" | "display" | "input" | "resolved">(
    "ready",
  );
  const [input, setInput] = useState<ReverseRecallDigit[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    onProgressChange?.({
      mistakes,
      resolved: phase === "resolved",
    });
  }, [mistakes, onProgressChange, phase]);
  const [retryNotice, setRetryNotice] = useState(false);
  const [finishedMs, setFinishedMs] = useState(0);
  const startedAtRef = useRef<number | null>(null);

  const sequence = (stage.sequences[attemptIndex] ??
    stage.sequences[0]!) as readonly ReverseRecallDigit[];
  const displayDurationMs = getReverseRecallDisplayMs(stage.length);

  useEffect(() => {
    if (phase !== "display") {
      return;
    }
    const timer = window.setTimeout(() => setPhase("input"), displayDurationMs);
    return () => window.clearTimeout(timer);
  }, [phase, attemptIndex, displayDurationMs]);

  const handleDigit = useCallback(
    (digit: ReverseRecallDigit) => {
      if (phase !== "input") {
        return;
      }
      if (input.length < stage.length) {
        playPuzzleCue("tap");
      }
      setInput((current) =>
        current.length >= stage.length ? current : [...current, digit],
      );
    },
    [input.length, phase, stage.length],
  );

  const handleSubmit = useCallback(() => {
    if (phase !== "input" || input.length !== stage.length) {
      return;
    }

    if (isReverseRecallMatch(sequence, input)) {
      playPuzzleCue("solve");
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(true);
      setPhase("resolved");
      return;
    }

    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    if (attemptIndex + 1 < stage.maxAttempts) {
      playPuzzleCue("lifeLoss");
      setAttemptIndex(attemptIndex + 1);
      setInput([]);
      setRetryNotice(true);
      setPhase("ready");
    } else {
      playPuzzleCue("mistake");
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(false);
      setPhase("resolved");
    }
  }, [attemptIndex, input, mistakes, phase, sequence, stage.length, stage.maxAttempts]);

  useEffect(() => {
    if (phase !== "input") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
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

      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        handleDigit(Number(event.key) as ReverseRecallDigit);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        if (input.length > 0) {
          playPuzzleCue("deselect");
        }
        setInput((current) => current.slice(0, -1));
      } else if (event.key === "Escape") {
        event.preventDefault();
        if (input.length > 0) {
          playPuzzleCue("deselect");
        }
        setInput([]);
      } else if (
        event.key === "Enter" &&
        input.length === stage.length &&
        !(target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement)
      ) {
        event.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleDigit, handleSubmit, input.length, phase, stage.length]);

  if (phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        {retryNotice && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>إدخال غير صحيح — استعد للمحاولة التالية</AlertTitle>
          </Alert>
        )}
        <p className="text-sm leading-relaxed text-muted-foreground">
          احفظ تسلسلًا من <bdi className="tabular-nums">{stage.length}</bdi> أرقام، ثم
          أعد إدخاله بالترتيب المعكوس (المحاولة{" "}
          <bdi className="tabular-nums">{attemptIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.maxAttempts}</bdi>).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction(startedAtRef);
            playPuzzleCue("step");
            setRetryNotice(false);
            setPhase("display");
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          اعرض الأرقام
        </Button>
      </div>
    );
  }

  if (phase === "resolved") {
    const expectedReversed = [...sequence].reverse();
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
          {passed ? "أحسنت! تسلسل عكسي صحيح" : "انتهت محاولات هذه المرحلة"}
        </Badge>
        <p className="text-sm text-muted-foreground">
          الإجابة الصحيحة (معكوسة):{" "}
          <bdi dir="ltr" className="tabular-nums font-semibold text-foreground">
            {expectedReversed.join(" ")}
          </bdi>
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "reverse_recall",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: finishedMs,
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

  if (phase === "display") {
    return (
      <LazyMotion features={domAnimation}>
        <div className="relative flex flex-col items-center gap-3 overflow-hidden rounded-xl border bg-card p-6">
          <p className="text-xs text-muted-foreground">
            احفظ التسلسل من اليسار إلى اليمين
          </p>
          <m.div
            key={`daily-rev-display-${attemptIndex}`}
            dir="ltr"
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
                : { duration: 0.15, ease: [0.23, 1, 0.32, 1] }
            }
            aria-hidden="true"
            className="flex flex-wrap items-center justify-center gap-3 text-4xl font-bold tracking-normal tabular-nums"
          >
            {sequence.map((digit, index) => (
              <span
                key={index}
                className="flex size-12 items-center justify-center rounded-lg border bg-background"
              >
                {digit}
              </span>
            ))}
          </m.div>

          <p className="sr-only" aria-live="polite" aria-atomic="true">
            تسلسل من {sequence.length} أرقام: {sequence.join("، ")}.
          </p>

          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden bg-muted/60"
          >
            {reducedMotion ? (
              <div className="h-full w-full bg-primary/40" />
            ) : (
              <>
                <m.div
                  key={`daily-rev-timer-${attemptIndex}`}
                  initial={{ transform: "scaleX(1)" }}
                  animate={{ transform: "scaleX(0)" }}
                  transition={{
                    duration: displayDurationMs / 1000,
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
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        اختفى التسلسل. أدخل {stage.length} أرقام بالترتيب المعكوس.
      </p>
      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <EyeOffIcon className="size-4" aria-hidden="true" />
        <span>أدخل التسلسل بالترتيب المعكوس</span>
      </div>

      <div
        dir="ltr"
        className="flex min-h-14 flex-wrap items-center justify-center gap-2 rounded-xl border bg-card px-4 py-3 text-2xl font-bold tabular-nums"
      >
        {Array.from({ length: stage.length }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex size-10 items-center justify-center rounded-md border",
              input[index] !== undefined
                ? "border-primary bg-primary/10 text-foreground"
                : "border-dashed text-muted-foreground",
            )}
          >
            {input[index] !== undefined ? input[index] : "•"}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <div dir="ltr" className="grid grid-cols-3 gap-2">
          {REVERSE_RECALL_DIGITS.slice(1).map((digit) => (
            <Button
              key={digit}
              type="button"
              variant="outline"
              size="lg"
              className="h-12 text-lg tabular-nums"
              onClick={() => handleDigit(digit)}
            >
              {digit}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12"
            onClick={() => {
              playPuzzleCue("deselect");
              setInput((current) => current.slice(0, -1));
            }}
            disabled={input.length === 0}
            aria-label="حذف رقم"
          >
            <DeleteIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 text-lg tabular-nums"
            onClick={() => handleDigit(0)}
          >
            <bdi>0</bdi>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12"
            onClick={() => {
              playPuzzleCue("deselect");
              setInput([]);
            }}
            disabled={input.length === 0}
          >
            مسح
          </Button>
        </div>
      </div>

      <Button
        type="button"
        size="lg"
        className="h-11 w-full"
        disabled={input.length !== stage.length}
        onClick={handleSubmit}
      >
        تحقّق
      </Button>

      <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
        يمكنك كتابة الأرقام مباشرة من لوحة المفاتيح والضغط على <bdi>Enter</bdi> للتحقّق.
      </p>
    </div>
  );
}
