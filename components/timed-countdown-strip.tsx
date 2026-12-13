"use client";

import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";

/** Shared entrance curve matching stimulus reveal animations. */
export const STIMULUS_REVEAL_EASE = [0.23, 1, 0.32, 1] as const;

/**
 * Ignores modifier-chorded shortcuts and events dispatched inside editable form
 * controls so game keyboard listeners never hijack user text entry.
 */
export function shouldIgnoreGameShortcut(
  event: KeyboardEvent,
  options: { readonly ignoreRepeat?: boolean } = {},
): boolean {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (options.ignoreRepeat === true && event.repeat)
  ) {
    return true;
  }

  const target = event.target;
  return (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  );
}

/**
 * Bottom linear `scaleX(1 -> 0)` countdown indicator with automatic
 * `prefers-reduced-motion` fallback.
 */
export function TimedCountdownStrip({
  timerKey,
  durationMs,
  trackClassName = "bg-muted/60",
  fallbackClassName = "bg-primary/40",
}: {
  readonly timerKey: string;
  readonly durationMs: number;
  readonly trackClassName?: string;
  readonly fallbackClassName?: string;
}) {
  const reducedMotion = useReducedMotion() === true;

  return (
    <LazyMotion features={domAnimation}>
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 h-1.5 overflow-hidden ${trackClassName}`}
      >
        {reducedMotion ? (
          <div className={`h-full w-full ${fallbackClassName}`} />
        ) : (
          <>
            <m.div
              key={timerKey}
              initial={{ transform: "scaleX(1)" }}
              animate={{ transform: "scaleX(0)" }}
              transition={{
                duration: durationMs / 1000,
                ease: "linear",
              }}
              className="h-full w-full origin-center bg-primary motion-reduce:hidden"
            />
            <div
              className={`hidden h-full w-full ${fallbackClassName} motion-reduce:block`}
            />
          </>
        )}
      </div>
    </LazyMotion>
  );
}
