"use client";

import { useEffect, useRef, useState } from "react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import {
  ArrowRightIcon,
  CircleCheckIcon,
  CircleXIcon,
  ShuffleIcon,
} from "lucide-react";

import { DailyGroupBand } from "@/components/daily/daily-group-band";
import { DailyTile } from "@/components/daily/daily-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import {
  canSubmitDailyGuess,
  deselectAll,
  MAX_DAILY_MISTAKES,
  startDailyAttempt,
  submitDailyGuess,
  toggleDailySelection,
  type DailyGameState,
} from "@/lib/game/daily-connections";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { createSeededRandom, shuffle } from "@/lib/game/shuffle";
import type { Puzzle } from "@/lib/game/schemas";
import { useElapsedTimer } from "@/lib/hooks/use-elapsed-timer";
import { useRovingGridNavigation } from "@/lib/hooks/use-roving-grid-navigation";
import { cn } from "cn";

function withShuffledOrder(state: DailyGameState): DailyGameState {
  const seedKey = `${state.puzzleDate}:${state.remainingWords.join("|")}`;
  return {
    ...state,
    remainingWords: shuffle(state.remainingWords, createSeededRandom(seedKey)),
  };
}

function MistakeCounter({
  mistakes,
  maxMistakes,
}: {
  readonly mistakes: number;
  readonly maxMistakes: number;
}) {
  const remaining = Math.max(0, maxMistakes - mistakes);

  return (
    <div
      role="status"
      aria-label={`الأخطاء ${mistakes} من ${maxMistakes}`}
      className="flex items-center justify-center gap-2"
    >
      <span className="text-sm leading-relaxed text-muted-foreground">
        الأخطاء <bdi className="tabular-nums">{mistakes}</bdi> من{" "}
        <bdi className="tabular-nums">{maxMistakes}</bdi>
      </span>
      <span className="flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: maxMistakes }, (_, index) => (
          <span
            key={index}
            className={cn(
              "size-2 rounded-full",
              index < remaining ? "bg-foreground/70" : "bg-border",
            )}
          />
        ))}
      </span>
    </div>
  );
}

function hasBoardActivity(state: DailyGameState): boolean {
  return (
    state.selectedWords.length > 0 ||
    state.mistakes > 0 ||
    state.revealedGroups.length > 0 ||
    state.guesses.length > 0
  );
}

interface WordConnectionsBoardProps {
  readonly puzzle: Puzzle;
  readonly puzzleDate?: CivilDate;
  readonly maxMistakes?: 3 | 4 | 5;
  readonly continueLabel?: string;
  readonly onContinue?: (attempt: DailyGameState, timeMs: number) => void;
  readonly onComplete?: (attempt: DailyGameState, timeMs: number) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
    readonly hasProgress?: boolean;
  }) => void;
}

/**
 * Reusable interactive 16-word connections board shared by standalone
 * /word-connections and the Word Connections stage of /daily.
 */
export function WordConnectionsBoard({
  puzzle,
  puzzleDate = "2026-12-01",
  maxMistakes = MAX_DAILY_MISTAKES,
  continueLabel,
  onContinue,
  onComplete,
  onProgressChange,
}: WordConnectionsBoardProps) {
  const [gameState, setGameState] = useState(() =>
    withShuffledOrder(startDailyAttempt(puzzle, puzzleDate)),
  );
  const [finishedTimeMs, setFinishedTimeMs] = useState(0);
  const [wrongGuessNotice, setWrongGuessNotice] = useState(false);
  const [shakingWrong, setShakingWrong] = useState(false);
  const reducedMotion = useReducedMotion();
  const { noteInteraction, measureElapsedMs } = useElapsedTimer();
  const shakeTimerRef = useRef<number | null>(null);
  const { setItemRef, getItemTabIndex, handleItemFocus, handleItemKeyDown } =
    useRovingGridNavigation({
      itemCount: gameState.remainingWords.length,
      columns: 4,
    });

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const clearWrongNotice = () => {
    if (wrongGuessNotice) {
      setWrongGuessNotice(false);
    }
  };

  const triggerWrongShake = () => {
    if (reducedMotion === true) {
      return;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setShakingWrong(true);
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null;
      setShakingWrong(false);
    }, 280);
  };

  const handleToggle = (word: string) => {
    noteInteraction();
    clearWrongNotice();
    const next = toggleDailySelection(gameState, word);
    if (next.selectedWords.length > gameState.selectedWords.length) {
      playPuzzleCue("tap");
    } else if (next.selectedWords.length < gameState.selectedWords.length) {
      playPuzzleCue("deselect");
    }
    setGameState(next);
    onProgressChange?.({
      mistakes: next.mistakes,
      resolved: next.status !== "in_progress",
      hasProgress: hasBoardActivity(next),
    });
  };

  const handleDeselectAll = () => {
    clearWrongNotice();
    playPuzzleCue("deselect");
    const next = deselectAll(gameState);
    setGameState(next);
    onProgressChange?.({
      mistakes: next.mistakes,
      resolved: next.status !== "in_progress",
      hasProgress: hasBoardActivity(next),
    });
  };

  const handleShuffle = () => {
    noteInteraction();
    clearWrongNotice();
    playPuzzleCue("step");
    setGameState((current) => ({
      ...current,
      remainingWords: shuffle(current.remainingWords),
    }));
  };

  const handleSubmit = () => {
    if (!canSubmitDailyGuess(gameState)) {
      return;
    }

    const next = submitDailyGuess(gameState, maxMistakes);
    const revealedNewGroup =
      next.revealedGroups.length > gameState.revealedGroups.length;
    const latestGroup = revealedNewGroup
      ? next.revealedGroups[next.revealedGroups.length - 1]
      : null;

    if (next.status === "won") {
      setWrongGuessNotice(false);
      playPuzzleCue("win");
    } else if (revealedNewGroup && latestGroup !== null) {
      setWrongGuessNotice(false);
      playPuzzleCue("groupReveal", { difficulty: latestGroup.difficulty });
    } else if (next.oneAway) {
      setWrongGuessNotice(false);
      playPuzzleCue("oneAway");
    } else if (next.mistakes > gameState.mistakes) {
      setWrongGuessNotice(true);
      triggerWrongShake();
      playPuzzleCue("mistake");
    }

    setGameState(next);
    onProgressChange?.({
      mistakes: next.mistakes,
      resolved: next.status !== "in_progress",
      hasProgress: hasBoardActivity(next),
    });

    if (next.status !== "in_progress") {
      const elapsed = measureElapsedMs();
      setFinishedTimeMs(elapsed);
      onComplete?.(next, elapsed);
    }
  };

  const canSubmit = canSubmitDailyGuess(gameState);

  if (gameState.status !== "in_progress" && continueLabel !== undefined && onContinue) {
    const won = gameState.status === "won";
    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={won ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {won ? (
            <CircleCheckIcon aria-hidden="true" />
          ) : (
            <CircleXIcon aria-hidden="true" />
          )}
          {won ? "أحسنت! حللت جميع المجموعات" : "انتهت محاولات هذه المرحلة"}
        </Badge>
        <div className="flex flex-col gap-2" aria-label="حل المرحلة">
          {gameState.revealedGroups.map((group) => (
            <DailyGroupBand key={group.difficulty} group={group} />
          ))}
        </div>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() => onContinue(gameState, finishedTimeMs)}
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

  return (
    <div className="flex flex-col gap-3">
      {gameState.revealedGroups.length > 0 && (
        <div className="flex flex-col gap-2">
          {gameState.revealedGroups.map((group) => (
            <DailyGroupBand key={group.difficulty} group={group} />
          ))}
        </div>
      )}
      <LazyMotion features={domAnimation}>
        <m.ul
          className="grid grid-cols-4 gap-1.5 sm:gap-2"
          aria-label="كلمات اللغز"
          animate={
            shakingWrong && reducedMotion !== true
              ? { x: [0, -6, 6, -4, 4, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
        >
          {gameState.remainingWords.map((word, index) => (
            <m.li
              key={word}
              initial={reducedMotion === true ? false : { opacity: 0.9, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            >
              <DailyTile
                ref={setItemRef(index)}
                word={word}
                selected={gameState.selectedWords.includes(word)}
                tabIndex={getItemTabIndex(index)}
                onToggle={() => handleToggle(word)}
                onFocus={() => handleItemFocus(index)}
                onKeyDown={(event) => handleItemKeyDown(event, index)}
              />
            </m.li>
          ))}
        </m.ul>
      </LazyMotion>
      {gameState.oneAway && (
        <p
          role="status"
          className="rounded-lg bg-accent px-3 py-2 text-center text-sm font-medium leading-relaxed text-accent-foreground"
        >
          قريب جدًا
        </p>
      )}
      {!gameState.oneAway && wrongGuessNotice && (
        <p
          role="status"
          className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-center text-sm font-medium leading-relaxed text-destructive"
        >
          ليست مجموعة صحيحة — حاول مرّة أخرى.
        </p>
      )}
      <MistakeCounter mistakes={gameState.mistakes} maxMistakes={maxMistakes} />
      <div
        role="group"
        aria-label="أدوات التحكم"
        className="flex flex-wrap justify-center gap-2"
      >
        <Button
          type="button"
          size="lg"
          className="h-11"
          onClick={handleSubmit}
          disabled={!canSubmit}
        >
          إرسال
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          onClick={handleDeselectAll}
          disabled={gameState.selectedWords.length === 0}
        >
          <CircleXIcon data-icon="inline-start" aria-hidden="true" />
          إلغاء التحديد
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          onClick={handleShuffle}
        >
          <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
          خلط
        </Button>
      </div>
    </div>
  );
}
