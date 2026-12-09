"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2Icon,
  ClockIcon,
  FlameIcon,
  TriangleAlertIcon,
  XCircleIcon,
} from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { cn } from "cn";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getGamePostMessage, type GamePostErrorCode } from "@/lib/api/game-post";
import type { BlitzQuestionType } from "@/lib/game/speed-blitz-core";
import {
  formatBlitzCountdown,
  parseBlitzQuestionDisplay,
  type BlitzRunSessionState,
} from "@/lib/game/speed-blitz-run";
import {
  BLITZ_COMBO_BONUS_THRESHOLD,
  BLITZ_RUN_DURATION_MS,
} from "@/lib/progression/speed-blitz";
import { BlitzSurface } from "./blitz-surface";

interface BlitzPlayStageProps {
  readonly run: BlitzRunSessionState;
  readonly answerPending: boolean;
  readonly answerErrorCode: GamePostErrorCode | null;
  readonly finishing: boolean;
  readonly onAnswer: (answer: string) => void;
  readonly onTimeUp: () => void;
  readonly onEndEarly: () => void;
}

const QUESTION_TYPE_LABELS: Readonly<Record<BlitzQuestionType, string>> = {
  arithmetic: "حساب سريع",
  sequence: "متتالية أرقام",
  odd_one_out: "المختلف",
  pattern: "إكمال النمط",
};

const BLITZ_TIMER_CRITICAL_MS = 10_000;

interface BlitzCountdownTimerProps {
  readonly durationMs: number;
  readonly stopped: boolean;
  readonly onTimeUp: () => void;
}

/**
 * Isolated 1 Hz countdown badge so 1-second ticks never re-render the
 * surrounding Speed Blitz question, buttons, or score UI. Syncs immediately
 * when a backgrounded tab becomes visible again.
 */
function BlitzCountdownTimer({
  durationMs,
  stopped,
  onTimeUp,
}: BlitzCountdownTimerProps) {
  const startedPerfRef = useRef<number | null>(null);
  const timeUpFiredRef = useRef(false);
  const onTimeUpRef = useRef(onTimeUp);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.ceil(durationMs / 1000),
  );

  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  useEffect(() => {
    if (stopped) {
      return;
    }

    const origin = startedPerfRef.current ?? performance.now();
    startedPerfRef.current = origin;

    let tickTimeout: number | null = null;
    let expireTimeout: number | null = null;

    const triggerTimeUp = () => {
      if (timeUpFiredRef.current) {
        return;
      }
      timeUpFiredRef.current = true;
      setRemainingSeconds(0);
      onTimeUpRef.current();
    };

    const syncClock = () => {
      if (tickTimeout !== null) {
        window.clearTimeout(tickTimeout);
        tickTimeout = null;
      }
      if (expireTimeout !== null) {
        window.clearTimeout(expireTimeout);
        expireTimeout = null;
      }

      const elapsed = Math.max(0, performance.now() - origin);
      const remaining = Math.max(0, durationMs - elapsed);
      setRemainingSeconds(Math.ceil(remaining / 1000));

      if (remaining <= 0) {
        triggerTimeUp();
        return;
      }

      expireTimeout = window.setTimeout(triggerTimeUp, remaining);
      const msToNextSecondBoundary = remaining % 1000;
      const delay = (msToNextSecondBoundary === 0 ? 1000 : msToNextSecondBoundary) + 16;
      tickTimeout = window.setTimeout(syncClock, Math.min(remaining, delay));
    };

    syncClock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncClock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (tickTimeout !== null) {
        window.clearTimeout(tickTimeout);
      }
      if (expireTimeout !== null) {
        window.clearTimeout(expireTimeout);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [durationMs, stopped]);

  const formatted = formatBlitzCountdown(remainingSeconds * 1000);
  const isCriticalTime = remainingSeconds * 1000 <= BLITZ_TIMER_CRITICAL_MS;

  return (
    <div
      role="timer"
      aria-label={`الوقت المتبقي ${formatted}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-base font-bold leading-snug sm:px-3",
        isCriticalTime
          ? "border-destructive/50 bg-destructive/10 text-destructive"
          : "border-primary/40 bg-primary/10 text-primary",
      )}
    >
      <ClockIcon className="size-4" aria-hidden="true" />
      <bdi className="tabular-nums">{formatted}</bdi>
    </div>
  );
}

interface BlitzRunProgressStripProps {
  readonly durationMs: number;
  readonly reducedMotion: boolean;
}

/**
 * GPU-only linear scaleX progress bar that re-anchors to wall-clock elapsed
 * time whenever a backgrounded tab returns to visibility.
 */
function BlitzRunProgressStrip({
  durationMs,
  reducedMotion,
}: BlitzRunProgressStripProps) {
  const startedPerfRef = useRef<number | null>(null);
  const [barSync, setBarSync] = useState<{
    readonly key: number;
    readonly startScale: number;
    readonly durationSeconds: number;
  }>(() => ({
    key: 0,
    startScale: 1,
    durationSeconds: durationMs / 1000,
  }));

  useEffect(() => {
    if (reducedMotion) {
      return;
    }

    const origin = startedPerfRef.current ?? performance.now();
    startedPerfRef.current = origin;

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      const elapsed = Math.max(0, performance.now() - origin);
      const remaining = Math.max(0, durationMs - elapsed);
      setBarSync((previous) => ({
        key: previous.key + 1,
        startScale: Math.max(0, Math.min(1, remaining / durationMs)),
        durationSeconds: Math.max(0, remaining / 1000),
      }));
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [durationMs, reducedMotion]);

  return (
    <LazyMotion features={domAnimation}>
      <div
        aria-hidden="true"
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        {reducedMotion ? (
          <div className="h-full w-full bg-primary/45" />
        ) : (
          <>
            <m.div
              key={barSync.key}
              initial={{ transform: `scaleX(${barSync.startScale})` }}
              animate={{ transform: "scaleX(0)" }}
              transition={{
                duration: barSync.durationSeconds,
                ease: "linear",
              }}
              className="h-full w-full origin-center bg-primary motion-reduce:hidden"
            />
            <div className="hidden h-full w-full bg-primary/45 motion-reduce:block" />
          </>
        )}
      </div>
    </LazyMotion>
  );
}

/**
 * Active 90-second Speed Blitz loop (PRD §5.16): isolated 1 Hz countdown leaf,
 * GPU-only linear scaleX progress bar with reduced-motion + visibility re-sync,
 * instant per-answer server ack reconciliation, and 1–4 keyboard shortcuts with
 * zero animation on rapid question swaps or answer buttons.
 */
export function BlitzPlayStage({
  run,
  answerPending,
  answerErrorCode,
  finishing,
  onAnswer,
  onTimeUp,
  onEndEarly,
}: BlitzPlayStageProps) {
  const reducedMotion = useReducedMotion() === true;
  const [timeUp, setTimeUp] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const onTimeUpRef = useRef(onTimeUp);

  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  const handleTimerExpire = () => {
    setTimeUp(true);
    onTimeUpRef.current();
  };

  const question = run.currentQuestion;
  const inputsDisabled = answerPending || finishing || timeUp || question === null;

  useEffect(() => {
    if (inputsDisabled || question === null) {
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

      if (event.key >= "1" && event.key <= "4") {
        const option = question.payload.options[Number(event.key) - 1];
        if (option !== undefined) {
          event.preventDefault();
          onAnswer(option);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inputsDisabled, question, onAnswer]);

  const display =
    question !== null ? parseBlitzQuestionDisplay(question.payload) : null;

  return (
    <BlitzSurface aria-label="جولة التحدّي السريع">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BlitzCountdownTimer
          durationMs={BLITZ_RUN_DURATION_MS}
          stopped={finishing || timeUp}
          onTimeUp={handleTimerExpire}
        />

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="rounded-lg border bg-card px-2 py-1 text-center sm:px-2.5">
            <span className="block text-xs leading-relaxed text-muted-foreground">
              النقاط
            </span>
            <span className="text-base font-bold leading-snug text-foreground">
              <bdi className="tabular-nums">{run.score}</bdi>
            </span>
          </div>
          <div
            className={cn(
              "rounded-lg border px-2 py-1 text-center sm:px-2.5",
              run.combo > 0
                ? "border-primary/40 bg-primary/10 text-primary"
                : "bg-card text-foreground",
            )}
          >
            <span className="flex items-center justify-center gap-0.5 text-xs leading-relaxed text-muted-foreground">
              <FlameIcon className="size-3" aria-hidden="true" />
              كومبو
            </span>
            <span className="text-base font-bold leading-snug">
              <bdi className="tabular-nums">{run.combo}</bdi>
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-11 px-2.5 sm:px-3"
            disabled={finishing || timeUp}
            onClick={() => setConfirmEndOpen(true)}
          >
            إنهاء
          </Button>
        </div>
      </div>

      {/* 90-second run progress strip: GPU-only linear scaleX with static reduced-motion fallback. */}
      <BlitzRunProgressStrip
        durationMs={BLITZ_RUN_DURATION_MS}
        reducedMotion={reducedMotion}
      />

      <div className="flex items-center justify-between gap-2 text-xs leading-relaxed text-muted-foreground">
        <span>
          المستوى الحالي:{" "}
          <strong className="font-semibold text-foreground">
            <bdi className="tabular-nums">{run.currentTier}</bdi>
          </strong>
        </span>
        <span>
          الصحيحة: <bdi className="tabular-nums font-semibold">{run.correct}</bdi>
        </span>
      </div>

      {/* Fixed-height feedback strip so acks never cause layout shift. */}
      <div className="flex min-h-9 items-center justify-center">
        {answerErrorCode !== null ? (
          <p
            role="status"
            className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-medium leading-relaxed text-destructive"
          >
            <TriangleAlertIcon className="size-3.5 shrink-0" aria-hidden="true" />
            {getGamePostMessage(answerErrorCode)}
          </p>
        ) : run.lastFeedback !== null ? (
          <p
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium leading-relaxed",
              run.lastFeedback.correct
                ? "border-primary/35 bg-primary/10 text-foreground"
                : "border-destructive/35 bg-destructive/10 text-destructive",
            )}
          >
            {run.lastFeedback.correct ? (
              <>
                <CheckCircle2Icon
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
                إجابة صحيحة (
                <bdi className="tabular-nums font-bold">+{run.lastFeedback.points}</bdi>
                )
                {run.lastFeedback.comboAfter > BLITZ_COMBO_BONUS_THRESHOLD
                  ? "، مكافأة كومبو!"
                  : ""}
              </>
            ) : (
              <>
                <XCircleIcon className="size-3.5" aria-hidden="true" />
                إجابة غير صحيحة، عاد الكومبو إلى <bdi className="tabular-nums">0</bdi>
              </>
            )}
          </p>
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">
            اختر الإجابة الصحيحة بأسرع ما يمكن.
          </p>
        )}
      </div>

      {question !== null && display !== null ? (
        <>
          <div className="flex min-h-44 flex-col items-center justify-center gap-4 rounded-xl border bg-card px-5 py-6 text-center">
            <Badge variant="secondary">{QUESTION_TYPE_LABELS[display.kind]}</Badge>

            <h1 className="text-lg font-semibold leading-snug text-foreground">
              {display.stem}
            </h1>

            {display.expression !== null && (
              <p className="text-4xl font-bold leading-snug text-foreground select-none">
                <bdi className="tabular-nums">{display.expression}</bdi>
              </p>
            )}

            {display.tokens.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {display.tokens.map((token, index) => {
                  const isMissing = token === "؟";
                  return (
                    <span
                      key={`${question.id}-tok-${index}`}
                      className={cn(
                        "inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border px-3 py-1 text-base font-bold leading-snug",
                        isMissing
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-foreground",
                      )}
                    >
                      <bdi className="tabular-nums">{token}</bdi>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {question.payload.prompt}
          </p>

          {/* Zero animation on rapid-fire answer buttons (review-animations #2). */}
          <div
            role="group"
            aria-label="خيارات الإجابة"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {question.payload.options.map((option, index) => {
              const isSelectedPending = answerPending && run.pendingAnswer === option;

              return (
                <Button
                  key={`${question.id}-${option}`}
                  type="button"
                  variant={isSelectedPending ? "default" : "outline"}
                  size="lg"
                  disabled={inputsDisabled}
                  onClick={() => onAnswer(option)}
                  className="h-auto min-h-14 justify-between gap-2 px-4 py-3 text-base font-semibold whitespace-normal"
                >
                  <span className="text-start leading-snug">
                    <bdi className="tabular-nums">{option}</bdi>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5">
                    {isSelectedPending && <Spinner aria-hidden="true" />}
                    <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
                      <bdi className="tabular-nums">{index + 1}</bdi>
                    </kbd>
                  </span>
                </Button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="flex min-h-44 items-center justify-center rounded-xl border bg-card p-6 text-center">
          <p
            role="status"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Spinner aria-hidden="true" />
            جارٍ إنهاء الجولة…
          </p>
        </div>
      )}

      <ConfirmActionDialog
        open={confirmEndOpen && !finishing && !timeUp}
        title="إنهاء الجولة الآن؟"
        description="سيتم إنهاء جولة التحدّي السريع مبكرًا وحساب النتيجة الحالية فقط."
        confirmLabel="إنهاء الجولة"
        confirmVariant="destructive"
        onOpenChange={setConfirmEndOpen}
        onConfirm={() => {
          setConfirmEndOpen(false);
          onEndEarly();
        }}
      />
    </BlitzSurface>
  );
}
