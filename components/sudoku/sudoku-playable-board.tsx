"use client";

import { useState } from "react";
import Link from "next/link";
import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { trackGameFinished } from "@/lib/analytics/track-analytics-event";
import { playPuzzleCue, unlockPuzzleAudio } from "@/lib/audio/puzzle-sound";
import {
  GamePostError,
  getGamePostMessage,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { SudokuNextPuzzle, SudokuUnlocksSummary } from "@/lib/api/sudoku";
import { isCellEditable, type SudokuSize } from "@/lib/game/sudoku-core";
import {
  applyOptimisticSudokuSolve,
  applySudokuKeypadDigit,
  clearSudokuCell,
  countSudokuRemainingCells,
  createSudokuBoardState,
  hasSudokuBoardProgress,
  isSudokuBoardFilled,
  isSudokuBoardValidComplete,
  resetSudokuBoard,
  selectSudokuCell,
  supportsSudokuNotes,
  toggleSudokuNotesMode,
  undoSudokuMove,
  type SudokuBoardState,
} from "@/lib/game/sudoku-board";
import { useElapsedTimer } from "@/lib/hooks/use-elapsed-timer";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { isStaleSudokuChallengeErrorCode } from "@/lib/sudoku/fetch-sudoku-next";
import { useSudokuSubmit } from "@/lib/sudoku/use-sudoku-submit";
import { SudokuBoard } from "./sudoku-board";
import { SudokuKeypad } from "./sudoku-keypad";
import { SudokuSizeSelector } from "./sudoku-size-selector";

export interface CompletedSudokuResult {
  readonly size: SudokuSize;
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
  readonly newlyUnlockedSize: SudokuSize | null;
  readonly challengeToken: string | null;
  readonly solution: readonly number[] | null;
}

interface SudokuPlayableBoardProps {
  readonly puzzle: SudokuNextPuzzle;
  readonly unlocks: SudokuUnlocksSummary;
  readonly signedIn: boolean;
  readonly onSelectSize: (size: SudokuSize) => void;
  readonly onNewPuzzle: () => void;
  readonly onProgressChange?: (hasProgress: boolean) => void;
  readonly onSubmittingChange: (pending: boolean) => void;
  readonly onComplete: (result: CompletedSudokuResult) => void;
}

/**
 * Interactive board lifecycle for one fetched puzzle. Keyed on
 * (puzzle.challenge_token, size, round) by the parent so loading a new puzzle
 * resets board state and elapsed timing cleanly without effects.
 */
export function SudokuPlayableBoard({
  puzzle,
  unlocks,
  signedIn,
  onSelectSize,
  onNewPuzzle,
  onProgressChange,
  onSubmittingChange,
  onComplete,
}: SudokuPlayableBoardProps) {
  const [board, setBoard] = useState<SudokuBoardState>(() =>
    createSudokuBoardState({
      challengeToken: puzzle.challenge_token,
      size: puzzle.size,
      givens: puzzle.payload.givens,
    }),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const { noteInteraction, measureElapsedMs } = useElapsedTimer();
  const submit = useSudokuSubmit();

  const updateBoard = (next: SudokuBoardState) => {
    setValidationError(null);
    if (submit.isError) {
      submit.reset();
    }
    setBoard(next);
    onProgressChange?.(hasSudokuBoardProgress(next));
  };

  const handleSelectCell = (index: number) => {
    noteInteraction();
    unlockPuzzleAudio();
    playPuzzleCue("tap");
    setBoard((current) => selectSudokuCell(current, index));
  };

  const handleMoveSelection = (next: SudokuBoardState) => {
    noteInteraction();
    setBoard(next);
  };

  const handleEnterDigit = (digit: number) => {
    noteInteraction();
    unlockPuzzleAudio();
    const next = applySudokuKeypadDigit(board, digit);
    if (next !== board) {
      playPuzzleCue(
        next.conflicts.length > board.conflicts.length ? "conflict" : "tap",
      );
    }
    updateBoard(next);
  };

  const handleToggleNotesMode = () => {
    if (!supportsSudokuNotes(board.size)) {
      return;
    }
    noteInteraction();
    unlockPuzzleAudio();
    playPuzzleCue("tap");
    setBoard((current) => toggleSudokuNotesMode(current));
  };

  const handleClearCell = () => {
    noteInteraction();
    unlockPuzzleAudio();
    const next = clearSudokuCell(board);
    if (next !== board) {
      playPuzzleCue("deselect");
    }
    updateBoard(next);
  };

  const handleUndo = () => {
    noteInteraction();
    unlockPuzzleAudio();
    const next = undoSudokuMove(board);
    if (next !== board) {
      playPuzzleCue("deselect");
    }
    updateBoard(next);
  };

  const handleReset = () => {
    noteInteraction();
    unlockPuzzleAudio();
    const next = resetSudokuBoard(board);
    if (next !== board) {
      playPuzzleCue("deselect");
    }
    updateBoard(next);
  };

  const handleSubmit = () => {
    if (!isSudokuBoardFilled(board)) {
      return;
    }

    unlockPuzzleAudio();
    if (!isSudokuBoardValidComplete(board)) {
      playPuzzleCue("mistake");
      setValidationError(
        "تحتوي الشبكة على أرقام متكررة. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    const elapsedMs = measureElapsedMs();

    if (!signedIn) {
      playPuzzleCue("solve");
      trackGameFinished({
        game: "sudoku",
        signedIn: false,
        result: "won",
        timeMs: elapsedMs,
        mode: String(board.size),
      });
      markPwaGameCompleted();
      onComplete({
        size: board.size,
        elapsedMs,
        summary: null,
        newlyUnlockedSize: null,
        challengeToken: board.challengeToken,
        solution: [...board.grid],
      });
      return;
    }

    onSubmittingChange(true);
    submit.mutate(
      { challenge_token: board.challengeToken, solution: board.grid },
      {
        onSuccess: (summary) => {
          const { newlyUnlockedSize } = applyOptimisticSudokuSolve(unlocks, board.size);
          playPuzzleCue(
            newlyUnlockedSize !== null || summary.new_achievements.length > 0
              ? "achievement"
              : "solve",
          );
          trackGameFinished({
            game: "sudoku",
            signedIn: true,
            result: "won",
            timeMs: elapsedMs,
            mode: String(board.size),
          });
          markPwaGameCompleted();
          onComplete({
            size: board.size,
            elapsedMs,
            summary,
            newlyUnlockedSize,
            challengeToken: board.challengeToken,
            solution: [...board.grid],
          });
        },
        onSettled: () => {
          onSubmittingChange(false);
        },
      },
    );
  };

  const canEditSelected =
    board.selectedIndex !== null && isCellEditable(board.givens, board.selectedIndex);
  const canToggleNoteOnSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    (board.grid[board.selectedIndex] ?? 0) === 0;
  const canClearSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    ((board.grid[board.selectedIndex] ?? 0) !== 0 ||
      (board.notes[board.selectedIndex]?.length ?? 0) > 0);
  const hasProgress = hasSudokuBoardProgress(board);
  const remainingCells = countSudokuRemainingCells(board);
  const isFilled = isSudokuBoardFilled(board);

  const submitFailureCode: GamePostErrorCode | null =
    submit.isError && submit.error instanceof GamePostError ? submit.error.code : null;
  const isStaleChallenge =
    submitFailureCode !== null && isStaleSudokuChallengeErrorCode(submitFailureCode);

  return (
    <div className="flex flex-col gap-4">
      <div className="lg:hidden">
        <SudokuSizeSelector
          selectedSize={board.size}
          unlocks={unlocks}
          signedIn={signedIn}
          disabled={submit.isPending}
          onSelectSize={onSelectSize}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3">
          <SudokuBoard
            board={board}
            onSelectCell={handleSelectCell}
            onMoveSelection={handleMoveSelection}
            onEnterDigit={handleEnterDigit}
            onClearCell={handleClearCell}
            onToggleNotesMode={handleToggleNotesMode}
          />

          {board.conflicts.length > 0 ? (
            <p
              role="status"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm leading-relaxed text-destructive"
            >
              يوجد تكرار في صف أو عمود أو منطقة (
              <ArabicCount count={board.conflicts.length} unit="conflictingCell" />
              ).
            </p>
          ) : (
            <p
              aria-live="polite"
              className="text-center text-sm leading-relaxed text-muted-foreground"
            >
              {isFilled ? (
                "الشبكة مكتملة — جاهزة للإرسال."
              ) : (
                <>
                  متبقّى <ArabicCount count={remainingCells} unit="emptyCell" />.
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="hidden lg:block">
            <SudokuSizeSelector
              selectedSize={board.size}
              unlocks={unlocks}
              signedIn={signedIn}
              disabled={submit.isPending}
              onSelectSize={onSelectSize}
            />
          </div>

          {board.selectedIndex !== null && !canEditSelected && (
            <p
              role="status"
              className="rounded-lg border bg-muted/50 px-3 py-2 text-center text-xs leading-relaxed text-muted-foreground"
            >
              هذه خانة ثابتة — اختر خانة قابلة للتعديل لإدخال رقم.
            </p>
          )}

          {validationError !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{validationError}</AlertTitle>
            </Alert>
          )}

          {submitFailureCode !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>
                {getGamePostMessage(submitFailureCode)}
                {submitFailureCode === "UNAUTHORIZED" && (
                  <>
                    {" "}
                    <Link href="/signin?next=/sudoku" className="underline">
                      تسجيل الدخول
                    </Link>
                  </>
                )}
              </AlertTitle>
              {isStaleChallenge && (
                <AlertDescription className="col-start-2 mt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={submit.isPending}
                    onClick={onNewPuzzle}
                    className="h-11"
                  >
                    <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                    لغز جديد
                  </Button>
                </AlertDescription>
              )}
            </Alert>
          )}

          <SudokuKeypad
            size={board.size}
            notesMode={board.notesMode}
            canEditSelected={canEditSelected}
            canToggleNoteOnSelected={canToggleNoteOnSelected}
            canClearSelected={canClearSelected}
            canUndo={board.history.length > 0}
            canReset={hasProgress}
            canSubmit={isFilled && !isStaleChallenge}
            submitPending={submit.isPending}
            hasSubmitError={submitFailureCode !== null && !isStaleChallenge}
            onDigit={handleEnterDigit}
            onToggleNotesMode={handleToggleNotesMode}
            onClear={handleClearCell}
            onUndo={handleUndo}
            onReset={handleReset}
            onSubmit={handleSubmit}
          />

          <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
            يمكنك التنقّل بالأسهم وإدخال الأرقام من لوحة المفاتيح.
          </p>
        </div>
      </div>
    </div>
  );
}
