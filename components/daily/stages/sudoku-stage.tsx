"use client";

import { useRef, useState } from "react";
import { SkipForwardIcon, TriangleAlertIcon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { SudokuBoard } from "@/components/sudoku/sudoku-board";
import { SudokuKeypad } from "@/components/sudoku/sudoku-keypad";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { verifyDailyStage } from "@/lib/daily/verify-daily-stage";
import type { DailyStageOutcome, DailySudokuStage } from "@/lib/game/daily-bundle";
import { isCellEditable } from "@/lib/game/sudoku";
import {
  clearSudokuCell,
  countSudokuRemainingCells,
  createSudokuBoardState,
  enterSudokuDigit,
  isSudokuBoardFilled,
  isSudokuBoardValidComplete,
  resetSudokuBoard,
  selectSudokuCell,
  undoSudokuMove,
  type SudokuBoardState,
} from "@/lib/game/sudoku-board";
import { measureElapsedMs, noteInteraction } from "./stage-timing";

export function DailySudokuStageView({
  stage,
  continueLabel,
  finishPending,
  onStageComplete,
}: {
  readonly stage: DailySudokuStage;
  readonly continueLabel: string;
  readonly finishPending: boolean;
  readonly onStageComplete: (
    outcome: DailyStageOutcome,
    meta?: { readonly skipped?: boolean },
  ) => void;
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

  const canEditSelected =
    board.selectedIndex !== null && isCellEditable(board.givens, board.selectedIndex);
  const canClearSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    (board.grid[board.selectedIndex] ?? 0) !== 0;
  const remainingCells = countSudokuRemainingCells(board);
  const isFilled = isSudokuBoardFilled(board);

  const handleSubmit = async () => {
    if (!isFilled || verifying || finishPending) {
      return;
    }

    if (!isSudokuBoardValidComplete(board)) {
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
        setMistakes((count) => count + 1);
        setErrorMessage("الحل غير مطابق للحل الصحيح. راجع الأرقام وحاول مجددًا.");
        return;
      }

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
              setBoard((current) => selectSudokuCell(current, index));
            }}
            onMoveSelection={(next) => {
              noteInteraction(startedAtRef);
              setBoard(next);
            }}
            onEnterDigit={(digit) => {
              noteInteraction(startedAtRef);
              setErrorMessage(null);
              setBoard((current) => enterSudokuDigit(current, digit));
            }}
            onClearCell={() => {
              noteInteraction(startedAtRef);
              setErrorMessage(null);
              setBoard((current) => clearSudokuCell(current));
            }}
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
            canEditSelected={canEditSelected}
            canClearSelected={canClearSelected}
            canUndo={board.history.length > 0}
            canReset={
              board.history.length > 0 ||
              board.grid.some((value, index) => value !== board.givens[index])
            }
            canSubmit={isFilled && !verifying && !finishPending}
            submitPending={verifying || finishPending}
            hasSubmitError={errorMessage !== null}
            onDigit={(digit) => {
              noteInteraction(startedAtRef);
              setErrorMessage(null);
              setBoard((current) => enterSudokuDigit(current, digit));
            }}
            onClear={() => {
              noteInteraction(startedAtRef);
              setErrorMessage(null);
              setBoard((current) => clearSudokuCell(current));
            }}
            onUndo={() => setBoard((current) => undoSudokuMove(current))}
            onReset={() => setBoard((current) => resetSudokuBoard(current))}
            onSubmit={() => void handleSubmit()}
          />

          <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
            يمكنك التنقّل بالأسهم وإدخال الأرقام من لوحة المفاتيح.
          </p>

          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={verifying || finishPending}
            className="min-h-11 self-center px-3 text-sm text-muted-foreground"
            onClick={() =>
              onStageComplete(
                {
                  stageIndex: stage.stageIndex,
                  game: "sudoku",
                  difficulty: stage.difficulty,
                  passed: false,
                  mistakes,
                  timeMs: measureElapsedMs(startedAtRef),
                },
                { skipped: true },
              )
            }
          >
            <SkipForwardIcon
              data-icon="inline-start"
              className="rtl:-scale-x-100"
              aria-hidden="true"
            />
            تخطّي المرحلة ({continueLabel})
          </Button>
        </div>
      </div>
    </div>
  );
}
