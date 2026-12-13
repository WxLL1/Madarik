"use client";

import { useEffect } from "react";
import { CheckCircle2Icon, CheckIcon, XCircleIcon, XIcon } from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import {
  shouldIgnoreGameShortcut,
  STIMULUS_REVEAL_EASE,
  TimedCountdownStrip,
} from "@/components/timed-countdown-strip";
import { NBACK_STEP_DURATION_MS, type NBackChoice } from "@/lib/game/n-back";

/**
 * Handles `1` ("match") and `2` ("no_match") keyboard shortcuts during active
 * N-Back decision steps while ignoring modifier keys and editable fields.
 */
export function useNBackDecisionKeyboard({
  active,
  onChoose,
}: {
  readonly active: boolean;
  readonly onChoose: (choice: NBackChoice) => void;
}): void {
  useEffect(() => {
    if (!active) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreGameShortcut(event, { ignoreRepeat: true })) {
        return;
      }

      if (event.key === "1") {
        event.preventDefault();
        onChoose("match");
      } else if (event.key === "2") {
        event.preventDefault();
        onChoose("no_match");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, onChoose]);
}

/** RTL-aware GPU `scaleX` progress strip across the steps of an N-Back session. */
export function NBackStepProgressBar({
  stepIndex,
  totalSteps,
}: {
  readonly stepIndex: number;
  readonly totalSteps: number;
}) {
  const stepRatio = Math.min(1, (stepIndex + 1) / Math.max(1, totalSteps));
  return (
    <div
      aria-hidden="true"
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className="h-full w-full origin-left bg-primary/45 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none rtl:origin-right"
        style={{ transform: `scaleX(${stepRatio})` }}
      />
    </div>
  );
}

/**
 * Stimulus presentation card with GPU-only step entrance and a 2-second linear
 * countdown bar (respecting `prefers-reduced-motion`).
 */
export function NBackStimulusCard({
  stepKey,
  timerKey,
  stepNumber,
  symbol,
  compact = false,
}: {
  readonly stepKey: string;
  readonly timerKey: string;
  readonly stepNumber: number;
  readonly symbol: string | null;
  readonly compact?: boolean;
}) {
  const reducedMotion = useReducedMotion() === true;

  return (
    <LazyMotion features={domAnimation}>
      <div
        className={cn(
          "relative flex flex-col items-center justify-center overflow-hidden rounded-xl border bg-card px-6",
          compact ? "min-h-40 py-7" : "min-h-44 py-8",
        )}
      >
        <span className="absolute top-3 start-3 text-xs leading-relaxed text-muted-foreground">
          <bdi className="tabular-nums">#{stepNumber}</bdi>
        </span>

        <m.div
          key={stepKey}
          initial={
            reducedMotion ? { opacity: 0.6 } : { opacity: 0, transform: "scale(0.96)" }
          }
          animate={
            reducedMotion ? { opacity: 1 } : { opacity: 1, transform: "scale(1)" }
          }
          transition={
            reducedMotion
              ? { duration: 0.1 }
              : { duration: 0.15, ease: STIMULUS_REVEAL_EASE }
          }
          className="flex flex-col items-center justify-center"
        >
          <span
            aria-hidden="true"
            className={cn(
              "font-bold leading-snug text-foreground select-none",
              compact ? "text-6xl sm:text-7xl" : "text-7xl sm:text-8xl",
            )}
          >
            {symbol}
          </span>
        </m.div>

        <TimedCountdownStrip timerKey={timerKey} durationMs={NBACK_STEP_DURATION_MS} />
      </div>
    </LazyMotion>
  );
}

/** Screen-reader live region announcing each N-Back letter step. */
export function NBackStepAriaLive({
  stepIndex,
  totalSteps,
  spokenName,
  isWarmup,
}: {
  readonly stepIndex: number;
  readonly totalSteps: number;
  readonly spokenName: string;
  readonly isWarmup: boolean;
}) {
  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      الخطوة {stepIndex + 1} من {totalSteps}: حرف {spokenName}
      {isWarmup ? "، خطوة تهيئة" : ""}
    </p>
  );
}

/** Shared Arabic prompt asking whether the current stimulus matches N steps back. */
export function NBackComparisonQuestion({ level }: { readonly level: 2 | 3 }) {
  return (
    <p className="text-sm font-medium leading-relaxed text-foreground">
      هل يطابق الحرف الحالي الحرف قبل{" "}
      {level === 2 ? (
        "خطوتين؟"
      ) : (
        <>
          <bdi className="tabular-nums">3</bdi> خطوات؟
        </>
      )}
    </p>
  );
}

/** Instant semantic badge confirming whether the step answer matched. */
export function NBackAnswerFeedbackBadge({
  isCorrect,
}: {
  readonly isCorrect: boolean;
}) {
  return (
    <p
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium leading-relaxed",
        isCorrect
          ? "border-primary/30 bg-primary/10 text-foreground"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {isCorrect ? (
        <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
      ) : (
        <XCircleIcon className="size-3.5" aria-hidden="true" />
      )}
      {isCorrect ? "إجابة صحيحة" : "إجابة غير صحيحة"}
    </p>
  );
}

/** Touch + keyboard (`1`/`2`) decision controls shared by standalone and daily N-Back. */
export function NBackDecisionButtons({
  currentChoice,
  disabled,
  showIcons = false,
  onChoose,
}: {
  readonly currentChoice: NBackChoice | null;
  readonly disabled: boolean;
  readonly showIcons?: boolean;
  readonly onChoose: (choice: NBackChoice) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button
        type="button"
        variant={currentChoice === "match" ? "default" : "outline"}
        size="lg"
        disabled={disabled}
        aria-pressed={currentChoice === "match"}
        onClick={() => onChoose("match")}
        className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
      >
        <span className="inline-flex items-center gap-2">
          {showIcons && <CheckIcon data-icon="inline-start" aria-hidden="true" />}
          متطابق
        </span>
        <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
          <bdi className="tabular-nums">1</bdi>
        </kbd>
      </Button>

      <Button
        type="button"
        variant={currentChoice === "no_match" ? "default" : "outline"}
        size="lg"
        disabled={disabled}
        aria-pressed={currentChoice === "no_match"}
        onClick={() => onChoose("no_match")}
        className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
      >
        <span className="inline-flex items-center gap-2">
          {showIcons && <XIcon data-icon="inline-start" aria-hidden="true" />}
          غير متطابق
        </span>
        <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
          <bdi className="tabular-nums">2</bdi>
        </kbd>
      </Button>
    </div>
  );
}
