"use client";

import { useEffect } from "react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import {
  shouldIgnoreGameShortcut,
  STIMULUS_REVEAL_EASE,
  TimedCountdownStrip,
} from "@/components/timed-countdown-strip";
import type { ReverseRecallDigit } from "@/lib/game/reverse-recall";

/**
 * Shared desktop keyboard controller (`0`–`9`, `Backspace`, `Escape`, `Enter`)
 * for Reverse Sequence Recall input phases.
 */
export function useReverseRecallKeyboard({
  active,
  canSubmit,
  onDigit,
  onBackspace,
  onClear,
  onSubmit,
}: {
  readonly active: boolean;
  readonly canSubmit: boolean;
  readonly onDigit: (digit: ReverseRecallDigit) => void;
  readonly onBackspace: () => void;
  readonly onClear: () => void;
  readonly onSubmit: () => void;
}): void {
  useEffect(() => {
    if (!active) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreGameShortcut(event)) {
        return;
      }

      const target = event.target;
      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        onDigit(Number(event.key) as ReverseRecallDigit);
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        onBackspace();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        onClear();
        return;
      }

      if (
        event.key === "Enter" &&
        canSubmit &&
        !(target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement)
      ) {
        event.preventDefault();
        onSubmit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, canSubmit, onBackspace, onClear, onDigit, onSubmit]);
}

/**
 * Shared animated digit-sequence reveal card with GPU-only `scaleX` display
 * countdown bar and `prefers-reduced-motion` fallback.
 */
export function ReverseRecallDisplayCard({
  displayKey,
  timerKey,
  sequence,
  displayDurationMs,
  prompt,
  compact = false,
  announceSequence = true,
}: {
  readonly displayKey: string;
  readonly timerKey: string;
  readonly sequence: readonly ReverseRecallDigit[];
  readonly displayDurationMs: number;
  readonly prompt: string;
  readonly compact?: boolean;
  readonly announceSequence?: boolean;
}) {
  const reducedMotion = useReducedMotion() === true;

  return (
    <LazyMotion features={domAnimation}>
      <div
        className={cn(
          "relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border bg-card",
          compact ? "p-6" : "min-h-40 px-4 py-6",
        )}
      >
        <p className="text-xs font-medium leading-relaxed text-muted-foreground">
          {prompt}
        </p>

        <m.div
          key={displayKey}
          dir="ltr"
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
          aria-hidden="true"
          className={cn(
            "flex flex-wrap items-center justify-center tabular-nums",
            compact ? "gap-3 text-4xl font-bold tracking-normal" : "gap-2",
          )}
        >
          {sequence.map((digit, index) =>
            compact ? (
              <span
                key={`seq-${index}`}
                className="flex size-12 items-center justify-center rounded-lg border bg-background"
              >
                {digit}
              </span>
            ) : (
              <div
                key={`seq-${index}`}
                className="flex w-10 flex-col items-center justify-center rounded-lg border border-primary/40 bg-primary/10 py-2 sm:w-12"
              >
                <span className="text-xs leading-relaxed text-muted-foreground">
                  <bdi className="tabular-nums">{index + 1}</bdi>
                </span>
                <span className="text-2xl font-bold leading-snug text-foreground select-none">
                  <bdi className="tabular-nums">{digit}</bdi>
                </span>
              </div>
            ),
          )}
        </m.div>

        {announceSequence && (
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            تسلسل من {sequence.length} أرقام: {sequence.join("، ")}.
          </p>
        )}

        <TimedCountdownStrip timerKey={timerKey} durationMs={displayDurationMs} />
      </div>
    </LazyMotion>
  );
}
