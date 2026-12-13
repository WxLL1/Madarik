"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckIcon, DeleteIcon, EraserIcon } from "lucide-react";
import { cn } from "cn";

import { LivesHearts } from "@/components/lives-hearts";
import {
  ReverseRecallDisplayCard,
  useReverseRecallKeyboard,
} from "@/components/reverse-recall/reverse-recall-play-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import {
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  canSubmitReverseRecallInput,
  type ReverseRecallDigit,
  type ReverseRecallGameState,
} from "@/lib/game/reverse-recall";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { ReverseRecallSurface } from "./reverse-recall-surface";

const REVERSE_WRONG_BREATH_MS = 700;

interface ReverseRecallPlayStageProps {
  readonly sessionId: number;
  readonly game: ReverseRecallGameState;
  readonly personalBestLength: number;
  readonly onHideSequence: () => void;
  readonly onDigit: (digit: ReverseRecallDigit) => void;
  readonly onBackspace: () => void;
  readonly onClear: () => void;
  readonly onSubmit: () => void;
  readonly onExit: () => void;
}

const KEYPAD_DIGITS: readonly ReverseRecallDigit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/**
 * Active Reverse Sequence Recall loop (PRD §5.15): timed display window
 * keyed on (sessionId, attempts, phase), followed by an editable LTR reverse
 * digit buffer and numeric keypad (touch + keyboard).
 */
export function ReverseRecallPlayStage({
  sessionId,
  game,
  personalBestLength,
  onHideSequence,
  onDigit,
  onBackspace,
  onClear,
  onSubmit,
  onExit,
}: ReverseRecallPlayStageProps) {
  const roundKey = `${sessionId}-${game.attempts}`;
  const shouldHoldBreath =
    game.status === "playing" &&
    game.phase === "display" &&
    game.lastRound !== null &&
    !game.lastRound.correct;
  const [clearedBreathKey, setClearedBreathKey] = useState<string | null>(null);
  const inBreathPause = shouldHoldBreath && clearedBreathKey !== roundKey;

  const isDisplayPhase = game.phase === "display";
  const isSequenceVisible = isDisplayPhase && !inBreathPause;
  const isInputPhase = game.phase === "input";
  const canSubmit = canSubmitReverseRecallInput(game);
  const hasInput = isInputPhase && game.input.length > 0;
  const canAppend = isInputPhase && game.input.length < game.sequence.length;
  const headingRef = useFocusOnTransition(true, sessionId);

  const handleDigitInput = useCallback(
    (digit: ReverseRecallDigit) => {
      if (!canAppend) {
        return;
      }
      playPuzzleCue("tap");
      onDigit(digit);
    },
    [canAppend, onDigit],
  );

  const handleBackspaceInput = useCallback(() => {
    if (!hasInput) {
      return;
    }
    playPuzzleCue("deselect");
    onBackspace();
  }, [hasInput, onBackspace]);

  const handleClearInput = useCallback(() => {
    if (!hasInput) {
      return;
    }
    playPuzzleCue("deselect");
    onClear();
  }, [hasInput, onClear]);

  useEffect(() => {
    if (!inBreathPause) {
      return;
    }
    const timer = window.setTimeout(
      () => setClearedBreathKey(roundKey),
      REVERSE_WRONG_BREATH_MS,
    );
    return () => window.clearTimeout(timer);
  }, [inBreathPause, roundKey]);

  useEffect(() => {
    if (game.status !== "playing" || game.phase !== "display" || inBreathPause) {
      return;
    }

    const timer = window.setTimeout(onHideSequence, game.displayDurationMs);
    return () => window.clearTimeout(timer);
  }, [
    sessionId,
    game.status,
    game.phase,
    game.attempts,
    game.displayDurationMs,
    inBreathPause,
    onHideSequence,
  ]);

  useReverseRecallKeyboard({
    active: game.status === "playing" && game.phase === "input",
    canSubmit,
    onDigit: handleDigitInput,
    onBackspace: handleBackspaceInput,
    onClear: handleClearInput,
    onSubmit,
  });

  const previousRoundFeedback =
    isDisplayPhase && game.lastRound !== null
      ? game.lastRound.correct
        ? game.length > game.lastRound.sequence.length
          ? {
              variant: "correct" as const,
              text: `إجابة صحيحة، أحسنت! ارتفع الطول إلى ${game.length} أرقام.`,
            }
          : {
              variant: "correct" as const,
              text: `إجابة صحيحة، أحسنت! تواصل اللعب عند الطول الأقصى (${REVERSE_RECALL_MAX_LENGTH} أرقام).`,
            }
        : {
            variant: "wrong" as const,
            text: "إجابة غير صحيحة: خسرتَ روحًا، ويعاد الطول نفسه بتسلسل جديد.",
          }
      : null;

  return (
    <ReverseRecallSurface aria-label="جلسة الاستدعاء العكسي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-bold leading-snug outline-none"
          >
            الاستدعاء العكسي
          </h1>
          <Badge variant="secondary" className="tabular-nums">
            الطول <bdi>{game.length}</bdi>
          </Badge>
          {personalBestLength > 0 && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              الأفضل <bdi className="tabular-nums">{personalBestLength}</bdi>
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <LivesHearts lives={game.lives} maxLives={REVERSE_RECALL_LIVES} />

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

      {previousRoundFeedback !== null && (
        <p
          role="status"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm leading-relaxed",
            previousRoundFeedback.variant === "correct"
              ? "border-primary/30 bg-primary/10 text-foreground"
              : "border-destructive/30 bg-destructive/10 text-foreground",
          )}
        >
          {previousRoundFeedback.text}
        </p>
      )}

      {isSequenceVisible ? (
        <ReverseRecallDisplayCard
          displayKey={`${sessionId}-${game.attempts}-display`}
          timerKey={`timer-${sessionId}-${game.attempts}`}
          sequence={game.sequence}
          displayDurationMs={game.displayDurationMs}
          prompt="احفظ الأرقام من اليسار إلى اليمين:"
          announceSequence={false}
        />
      ) : (
        <div className="relative flex min-h-40 flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border bg-card px-4 py-6">
          <p className="text-xs font-medium leading-relaxed text-muted-foreground">
            {inBreathPause
              ? "استعدّ لمشاهدة التسلسل الجديد…"
              : "أدخل الأرقام بالترتيب العكسي:"}
          </p>

          {inBreathPause ? (
            <div
              dir="ltr"
              aria-hidden="true"
              className="flex flex-wrap justify-center gap-2 opacity-60"
            >
              {game.sequence.map((_, index) => (
                <div
                  key={`breath-${index}`}
                  className="flex w-10 flex-col items-center justify-center rounded-lg border border-border bg-background py-2 sm:w-12"
                >
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    <bdi className="tabular-nums">{index + 1}</bdi>
                  </span>
                  <span className="text-2xl font-bold leading-snug text-muted-foreground select-none">
                    ·
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div
              role="group"
              dir="ltr"
              aria-label="خانات الإدخال العكسي"
              className="flex flex-wrap justify-center gap-2"
            >
              {game.sequence.map((_, index) => {
                const enteredDigit = game.input[index];
                const isNextSlot = index === game.input.length;
                return (
                  <div
                    key={`slot-${index}`}
                    className={cn(
                      "flex w-10 flex-col items-center justify-center rounded-lg border py-2 sm:w-12",
                      enteredDigit !== undefined
                        ? "border-primary bg-primary/10 text-foreground"
                        : isNextSlot
                          ? "border-primary/60 bg-background text-muted-foreground"
                          : "border-dashed border-border bg-background text-muted-foreground",
                    )}
                  >
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      <bdi className="tabular-nums">{index + 1}</bdi>
                    </span>
                    <span className="text-2xl font-bold leading-snug">
                      {enteredDigit !== undefined ? (
                        <bdi className="tabular-nums">{enteredDigit}</bdi>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="select-none text-transparent"
                        >
                          0
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Screen-reader live region: exposes digits only while visible in display phase. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {inBreathPause
          ? "إجابة غير صحيحة. استعدّ، يظهر التسلسل الجديد بعد لحظة."
          : isSequenceVisible
            ? `تسلسل من ${game.sequence.length} أرقام: ${game.sequence.join("، ")}.`
            : `اختفى التسلسل. أدخل ${game.sequence.length} أرقام بالترتيب العكسي.`}
      </p>

      <p className="text-center text-sm leading-relaxed text-muted-foreground">
        {inBreathPause ? (
          "يستعدّ التسلسل الجديد…"
        ) : isSequenceVisible ? (
          "راقب التسلسل، سيختفي تلقائيًا بعد لحظات."
        ) : (
          <>
            أدخلتَ <bdi className="tabular-nums">{game.input.length}</bdi> من{" "}
            <bdi className="tabular-nums">{game.sequence.length}</bdi> أرقام.
          </>
        )}
      </p>

      {/* Zero entrance animation on high-frequency keypad/keyboard controls. */}
      <div className="flex flex-col gap-3">
        <div
          role="group"
          dir="ltr"
          aria-label="لوحة الأرقام"
          className="grid grid-cols-5 gap-2"
        >
          {KEYPAD_DIGITS.map((digit) => (
            <Button
              key={digit}
              type="button"
              variant="outline"
              size="lg"
              disabled={!canAppend}
              onClick={() => handleDigitInput(digit)}
              aria-label={`إدخال الرقم ${digit}`}
              className="h-12 text-base font-semibold"
            >
              <bdi className="tabular-nums">{digit}</bdi>
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!hasInput}
            onClick={handleBackspaceInput}
            className="h-11 min-w-28 flex-1"
          >
            <DeleteIcon data-icon="inline-start" aria-hidden="true" />
            حذف
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!hasInput}
            onClick={handleClearInput}
            className="h-11 min-w-28 flex-1"
          >
            <EraserIcon data-icon="inline-start" aria-hidden="true" />
            مسح الكل
          </Button>
        </div>

        <Button
          type="button"
          size="lg"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="h-11 w-full"
        >
          <CheckIcon data-icon="inline-start" aria-hidden="true" />
          إرسال
        </Button>

        <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
          يمكنك كتابة الأرقام مباشرة من لوحة المفاتيح والضغط على <bdi>Enter</bdi>{" "}
          للإرسال.
        </p>
      </div>
    </ReverseRecallSurface>
  );
}
