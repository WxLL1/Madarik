"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CircleXIcon, ShuffleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  MAX_DAILY_MISTAKES,
  canSubmitDailyGuess,
  deselectAll,
  restoreDailyAttempt,
  startDailyAttempt,
  submitDailyGuess,
  toggleDailySelection,
  type DailyGameState,
} from "@/lib/game/daily-connections";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { shuffle } from "@/lib/game/shuffle";
import type { Puzzle } from "@/lib/game/schemas";
import {
  trackDailyFinished,
  trackDailyStarted,
} from "@/lib/analytics/track-analytics-event";
import {
  emptyDailyRecord,
  useDailyAttemptStore,
} from "@/lib/daily/daily-attempt-store";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import { cn } from "cn";
import { DailyGroupBand } from "./daily-group-band";
import { DailyTile } from "./daily-tile";

/** One shuffled arrangement per started attempt; further shuffles are explicit. */
function withShuffledOrder(state: DailyGameState): DailyGameState {
  return { ...state, remainingWords: shuffle(state.remainingWords) };
}

/**
 * Records the first interaction instant once; later calls are no-ops. Lives at
 * module level: the purity rule forbids reading the clock inside render-scope
 * functions, and this is only ever called from event handlers.
 */
function noteFirstInteraction(startedAt: { current: number | null }): void {
  if (startedAt.current === null) {
    startedAt.current = Date.now();
  }
}

function MistakeCounter({ mistakes }: { readonly mistakes: number }) {
  const remaining = MAX_DAILY_MISTAKES - mistakes;

  return (
    <div
      role="status"
      aria-label={`الأخطاء ${mistakes} من ${MAX_DAILY_MISTAKES}`}
      className="flex items-center justify-center gap-2"
    >
      <span className="text-sm leading-relaxed text-muted-foreground">
        الأخطاء <bdi className="tabular-nums">{mistakes}</bdi> من{" "}
        <bdi className="tabular-nums">{MAX_DAILY_MISTAKES}</bdi>
      </span>
      <span className="flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: MAX_DAILY_MISTAKES }, (_, index) => (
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

interface DailyBoardProps {
  readonly puzzle: Puzzle;
  readonly puzzleDate: CivilDate;
  /** The restored attempt (server draft or session memory), or null for a
   *  fresh day. The engine rebuilds the board from it once, on mount. */
  readonly record: MadarikDailyRecord | null;
  /** Reports every resolved submission to the session layer, which records it
   *  in memory and — for a signed-in user — syncs the draft or the finish. */
  readonly onSubmit: (attempt: DailyGameState, timeMs: number) => void;
}

/**
 * The interactive daily board. All rules live in the pure engine
 * (lib/game/daily-connections): the board only renders engine state and hands
 * every submission to the session layer. An in-progress record restores the
 * solved groups and mistakes through the engine's idempotent start contract;
 * the current selection and tile order are not part of the record schema, so
 * a restored board starts with an empty selection and a fresh shuffle. The
 * layout animation derives positions from the grid itself, so it is
 * direction-safe in RTL, and it is skipped for reduced-motion users.
 */
export function DailyBoard({ puzzle, puzzleDate, record, onSubmit }: DailyBoardProps) {
  const [gameState, setGameState] = useState(() =>
    withShuffledOrder(
      startDailyAttempt(
        puzzle,
        puzzleDate,
        record !== null && record.status === "in_progress"
          ? restoreDailyAttempt(puzzle, puzzleDate, record)
          : undefined,
      ),
    ),
  );
  const reducedMotion = useReducedMotion();

  // The session attempt must exist before the first submission records a
  // guess; seeding is idempotent, so this is safe on every mount.
  // daily_started fires only when the attempt is actually created (a fresh
  // day, never a resumed session): the module-level store outlives React's
  // double effect invocation in development, so the same existence check that
  // makes seeding idempotent makes the event once-per-attempt.
  useEffect(() => {
    const current = useDailyAttemptStore.getState();
    const existing = current.puzzleDate === puzzleDate ? current.record : null;

    if (existing === null) {
      if (record === null) {
        trackDailyStarted(puzzleDate);
      }
      useDailyAttemptStore
        .getState()
        .actions.seedDailyAttempt(puzzleDate, record ?? emptyDailyRecord());
    }
    // The seed is the attempt's restored state, read exactly once on mount;
    // later prop changes must never rewrite a session already in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzleDate]);

  // Elapsed play time runs from the first interaction; the session layer
  // receives it through onSubmit on the terminal guess.
  const startedAtRef = useRef<number | null>(null);

  const handleToggle = (word: string) => {
    noteFirstInteraction(startedAtRef);
    setGameState((current) => toggleDailySelection(current, word));
  };

  const handleShuffle = () => {
    noteFirstInteraction(startedAtRef);
    setGameState((current) => ({
      ...current,
      remainingWords: shuffle(current.remainingWords),
    }));
  };

  const handleSubmit = () => {
    if (!canSubmitDailyGuess(gameState)) {
      return;
    }

    const next = submitDailyGuess(gameState);
    setGameState(next);

    const startedAt = startedAtRef.current;
    const timeMs =
      next.status !== "in_progress" && startedAt !== null ? Date.now() - startedAt : 0;

    onSubmit(next, timeMs);

    if (next.status !== "in_progress") {
      trackDailyFinished({
        puzzleDate,
        result: next.status,
        mistakes: next.mistakes,
        timeMs,
      });
    }
  };

  const canSubmit = canSubmitDailyGuess(gameState);

  return (
    <div className="flex flex-col gap-3">
      {gameState.revealedGroups.length > 0 && (
        <div className="flex flex-col gap-2">
          {gameState.revealedGroups.map((group) => (
            <DailyGroupBand key={group.difficulty} group={group} />
          ))}
        </div>
      )}
      <ul className="grid grid-cols-4 gap-2" aria-label="كلمات اللغز">
        {gameState.remainingWords.map((word) => (
          <motion.li key={word} layout={reducedMotion !== true}>
            <DailyTile
              word={word}
              selected={gameState.selectedWords.includes(word)}
              onToggle={() => handleToggle(word)}
            />
          </motion.li>
        ))}
      </ul>
      {gameState.oneAway && (
        <p
          role="status"
          className="rounded-lg bg-accent px-3 py-2 text-center text-sm font-medium leading-relaxed text-accent-foreground"
        >
          قريب جدًا
        </p>
      )}
      <MistakeCounter mistakes={gameState.mistakes} />
      <div role="group" aria-label="أدوات التحكم" className="flex justify-center gap-2">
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
          onClick={() => setGameState((current) => deselectAll(current))}
          disabled={gameState.selectedWords.length === 0}
        >
          <CircleXIcon data-icon="inline-start" />
          إلغاء التحديد
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          onClick={handleShuffle}
        >
          <ShuffleIcon data-icon="inline-start" />
          خلط
        </Button>
      </div>
    </div>
  );
}
