"use client";

import { useEffect, useRef, useState } from "react";
import { TriangleAlertIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { SudokuBoard } from "@/components/sudoku/sudoku-board";
import { SudokuKeypad } from "@/components/sudoku/sudoku-keypad";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { playPuzzleCue, unlockPuzzleAudio } from "@/lib/audio/puzzle-sound";
import { verifyDailyStage } from "@/lib/daily/verify-daily-stage";
import type { DailyStageOutcome, DailySudokuStage } from "@/lib/game/daily-bundle";
import { isCellEditable } from "@/lib/game/sudoku-core";
import {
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
import { measureElapsedMs, noteInteraction } from "./stage-timing";

export function DailySudokuStageView({
  stage,
  finishPending,
  onStageComplete,
  onProgressChange,
}: {
  readonly stage: DailySudokuStage;
  readonly finishPending: boolean;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
  }) => void;
}) {
  const [board, setBoard] = useState<SudokuBoardState>(() =>
    createSudokuBoardState({
      challengeToken: `daily-${stage.stageIndex}`,
      size: stage.size,
      givens: stage.givens,
    }),
  );
  const [mistakes, setMistakes] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    onProgressChange?.({
      mistakes,
      resolved: verifying,
    });
  }, [mistakes, onProgressChange, verifying]);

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
  const remainingCells = countSudokuRemainingCells(board);
  const isFilled = isSudokuBoardFilled(board);

  const handleDigitInput = (digit: number) => {
    noteInteraction(startedAtRef);
    unlockPuzzleAudio();
    setErrorMessage(null);
    setBoard((current) => {
      const next = applySudokuKeypadDigit(current, digit);
      if (next !== current) {
        playPuzzleCue(
          next.conflicts.length > current.conflicts.length ? "conflict" : "tap",
        );
      }
      return next;
    });
  };

  const handleToggleNotesMode = () => {
    if (!supportsSudokuNotes(board.size)) {
      return;
    }
    noteInteraction(startedAtRef);
    unlockPuzzleAudio();
    playPuzzleCue("tap");
    setBoard((current) => toggleSudokuNotesMode(current));
  };

  const handleClearInput = () => {
    noteInteraction(startedAtRef);
    unlockPuzzleAudio();
    setErrorMessage(null);
    setBoard((current) => {
      const next = clearSudokuCell(current);
      if (next !== current) {
        playPuzzleCue("deselect");
      }
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!isFilled || verifying || finishPending) {
      return;
    }

    unlockPuzzleAudio();
    if (!isSudokuBoardValidComplete(board)) {
      playPuzzleCue("mistake");
      setMistakes((count) => count + 1);
      setErrorMessage(
        "تحتوي الشبكة على أرقام متكررة. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    setVerifying(true);
    setErrorMessage(null);
    try {
      const valid = await verifyDailyStage({
        game: "sudoku",
        stageIndex: stage.stageIndex,
        difficulty: stage.difficulty,
        grid: board.grid,
      });

      if (!valid) {
        playPuzzleCue("mistake");
        setMistakes((count) => count + 1);
        setErrorMessage("الحل غير مطابق للحل الصحيح. راجع الأرقام وحاول مجددًا.");
        return;
      }

      playPuzzleCue("solve");
      onStageComplete({
        stageIndex: stage.stageIndex,
        game: "sudoku",
        difficulty: stage.difficulty,
        passed: true,
        mistakes,
        timeMs: measureElapsedMs(startedAtRef),
        sudokuSolution: [...board.grid],
      });
    } catch {
      setErrorMessage("تعذّر التحقّق من الحل الآن. أعد المحاولة.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        املأ شبكة سودوكو{" "}
        <bdi className="tabular-nums">
          {stage.size}×{stage.size}
        </bdi>{" "}
        دون تكرار في أي صف أو عمود أو منطقة.
      </p>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3">
          <SudokuBoard
            board={board}
            onSelectCell={(index) => {
              noteInteraction(startedAtRef);
              unlockPuzzleAudio();
              playPuzzleCue("tap");
              setBoard((current) => selectSudokuCell(current, index));
            }}
            onMoveSelection={(next) => {
              noteInteraction(startedAtRef);
              setBoard(next);
            }}
            onEnterDigit={handleDigitInput}
            onClearCell={handleClearInput}
            onToggleNotesMode={handleToggleNotesMode}
          />

          {board.conflicts.length > 0 ? (
            <p
              role="status"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              يوجد تكرار في صف أو عمود أو منطقة.
            </p>
          ) : (
            <p className="text-center text-sm text-muted-foreground" aria-live="polite">
              {isFilled ? (
                "الشبكة مكتملة — اضغط للتحقّق."
              ) : (
                <>
                  متبقّى <ArabicCount count={remainingCells} unit="emptyCell" />.
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {board.selectedIndex !== null && !canEditSelected && (
            <p
              role="status"
              className="rounded-lg border bg-muted/50 px-3 py-2 text-center text-xs leading-relaxed text-muted-foreground"
            >
              هذه خانة ثابتة — اختر خانة قابلة للتعديل لإدخال رقم.
            </p>
          )}

          {errorMessage !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{errorMessage}</AlertTitle>
            </Alert>
          )}

          <SudokuKeypad
            size={board.size}
            notesMode={board.notesMode}
            canEditSelected={canEditSelected}
            canToggleNoteOnSelected={canToggleNoteOnSelected}
            canClearSelected={canClearSelected}
            canUndo={board.history.length > 0}
            canReset={hasSudokuBoardProgress(board)}
            canSubmit={isFilled && !verifying && !finishPending}
            submitPending={verifying || finishPending}
            hasSubmitError={errorMessage !== null}
            onDigit={handleDigitInput}
            onToggleNotesMode={handleToggleNotesMode}
            onClear={handleClearInput}
            onUndo={() => {
              unlockPuzzleAudio();
              setBoard((current) => {
                const next = undoSudokuMove(current);
                if (next !== current) {
                  playPuzzleCue("deselect");
                }
                return next;
              });
            }}
            onReset={() => {
              unlockPuzzleAudio();
              setBoard((current) => {
                const next = resetSudokuBoard(current);
                if (next !== current) {
                  playPuzzleCue("deselect");
                }
                return next;
              });
            }}
            onSubmit={() => void handleSubmit()}
          />

          <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
            يمكنك التنقّل بالأسهم وإدخال الأرقام من لوحة المفاتيح.
          </p>
        </div>
      </div>
    </div>
  );
}
