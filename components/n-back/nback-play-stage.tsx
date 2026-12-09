"use client";

import { useCallback, useEffect } from "react";
import { CheckCircle2Icon, CheckIcon, XCircleIcon, XIcon } from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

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

const STIMULUS_EASE = [0.23, 1, 0.32, 1] as const;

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
  const reducedMotion = useReducedMotion() === true;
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

  useEffect(() => {
    if (!canRespond) {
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
        handleDecisionChoice("match");
      } else if (event.key === "2") {
        event.preventDefault();
        handleDecisionChoice("no_match");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canRespond, handleDecisionChoice]);

  const answeredCount = session.responses.filter((item) => item !== null).length;
  const stepRatio = Math.min(1, (session.currentStep + 1) / totalSteps);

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
        <div className="relative flex min-h-44 flex-col items-center justify-center overflow-hidden rounded-xl border bg-card px-6 py-8">
          <span className="absolute top-3 start-3 text-xs leading-relaxed text-muted-foreground">
            <bdi className="tabular-nums">#{session.currentStep + 1}</bdi>
          </span>

          <m.div
            key={`${sessionId}-${session.currentStep}`}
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
              className="text-7xl font-bold leading-snug text-foreground select-none sm:text-8xl"
            >
              {currentSymbol}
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
                  key={`timer-${sessionId}-${session.currentStep}`}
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
        الخطوة {session.currentStep + 1} من {totalSteps}: حرف {spokenName}
        {!isDecisionStep ? "، خطوة تهيئة" : ""}
      </p>

      <div className="flex min-h-12 flex-col items-center justify-center gap-2 text-center">
        {!isDecisionStep ? (
          <p className="text-sm font-medium leading-relaxed text-muted-foreground">
            خطوة تهيئة (<bdi className="tabular-nums">{session.currentStep + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{session.level}</bdi>): راقب الحرف واحفظه.
          </p>
        ) : (
          <p className="text-sm font-medium leading-relaxed text-foreground">
            هل يطابق الحرف الحالي الحرف قبل{" "}
            {session.level === 2 ? (
              "خطوتين؟"
            ) : (
              <>
                <bdi className="tabular-nums">3</bdi> خطوات؟
              </>
            )}
          </p>
        )}

        {currentResponse !== null ? (
          <p
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium leading-relaxed",
              currentResponse.isCorrect
                ? "border-primary/30 bg-primary/10 text-foreground"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {currentResponse.isCorrect ? (
              <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
            ) : (
              <XCircleIcon className="size-3.5" aria-hidden="true" />
            )}
            {currentResponse.isCorrect ? "إجابة صحيحة" : "إجابة غير صحيحة"}
          </p>
        ) : isDecisionStep ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            اختر قبل انتهاء الوقت.
          </p>
        ) : null}
      </div>

      {/* Zero entrance animation on keyboard/high-frequency decision buttons. */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant={currentResponse?.choice === "match" ? "default" : "outline"}
          size="lg"
          disabled={!canRespond}
          aria-pressed={currentResponse?.choice === "match"}
          onClick={() => handleDecisionChoice("match")}
          className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
        >
          <span className="inline-flex items-center gap-2">
            <CheckIcon data-icon="inline-start" aria-hidden="true" />
            متطابق
          </span>
          <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
            <bdi className="tabular-nums">1</bdi>
          </kbd>
        </Button>

        <Button
          type="button"
          variant={currentResponse?.choice === "no_match" ? "default" : "outline"}
          size="lg"
          disabled={!canRespond}
          aria-pressed={currentResponse?.choice === "no_match"}
          onClick={() => handleDecisionChoice("no_match")}
          className="h-12 justify-center px-4 text-base font-semibold sm:justify-between"
        >
          <span className="inline-flex items-center gap-2">
            <XIcon data-icon="inline-start" aria-hidden="true" />
            غير متطابق
          </span>
          <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
            <bdi className="tabular-nums">2</bdi>
          </kbd>
        </Button>
      </div>
    </NBackSurface>
  );
}
