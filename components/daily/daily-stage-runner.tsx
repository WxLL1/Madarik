"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  DeleteIcon,
  EyeOffIcon,
  FlameIcon,
  LayersIcon,
  PlayIcon,
  RotateCcwIcon,
  SkipForwardIcon,
  SproutIcon,
  TriangleAlertIcon,
  Undo2Icon,
  XCircleIcon,
} from "lucide-react";

import { DifficultyLegend } from "@/components/difficulty-legend";
import { LogicCluesList } from "@/components/logic-grid/logic-clues-list";
import { LogicPairTable } from "@/components/logic-grid/logic-pair-table";
import { MatrixGrid } from "@/components/matrix/matrix-grid";
import { SudokuBoard } from "@/components/sudoku/sudoku-board";
import { SudokuKeypad } from "@/components/sudoku/sudoku-keypad";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { WordConnectionsBoard } from "@/components/word-connections/word-connections-board";
import { verifyDailyStage } from "@/lib/daily/verify-daily-stage";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_DIFFICULTY_LABELS,
  DAILY_STAGE_GAME_LABELS,
  type DailyLogicStage,
  type DailyMatrixStage,
  type DailyNBackStage,
  type DailyReverseRecallStage,
  type DailyStage,
  type DailyStageDifficulty,
  type DailyStageOutcome,
  type DailySudokuStage,
  type DailyWordConnectionsStage,
} from "@/lib/game/daily-bundle";
import {
  countLogicPrimaryProgress,
  createLogicBoardState,
  evaluateLogicBoardHints,
  extractLogicPrimaryMapping,
  hasLogicBoardEdits,
  isLogicBoardValidComplete,
  listLogicCategoryPairs,
  logicPairKey,
  resetLogicBoard,
  toggleLogicBoardCell,
  undoLogicBoardMove,
  type LogicGridBoardState,
} from "@/lib/game/logic-grid-board";
import { isMatrixPatternMatch, MATRIX_REVEAL_DURATION_MS } from "@/lib/game/matrix";
import {
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  type NBackChoice,
} from "@/lib/game/n-back";
import {
  getReverseRecallDisplayMs,
  isReverseRecallMatch,
  REVERSE_RECALL_DIGITS,
  type ReverseRecallDigit,
} from "@/lib/game/reverse-recall";
import type { CivilDate } from "@/lib/game/riyadh-date";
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
import { isCellEditable } from "@/lib/game/sudoku";
import { cn } from "cn";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";

interface StageRunnerProps {
  readonly puzzleDate: CivilDate;
  readonly stage: DailyStage;
  readonly isLastStage: boolean;
  readonly finishPending?: boolean;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}

function getContinueLabel(isLastStage: boolean): string {
  return isLastStage ? "إنهاء وعرض النتيجة" : "متابعة إلى المرحلة التالية";
}

function noteInteraction(ref: { current: number | null }): void {
  if (ref.current === null) {
    ref.current = Date.now();
  }
}

function measureElapsedMs(ref: { current: number | null }): number {
  return ref.current === null ? 0 : Math.max(0, Date.now() - ref.current);
}

function DifficultyHeaderIcon({
  difficulty,
}: {
  readonly difficulty: DailyStageDifficulty;
}) {
  switch (difficulty) {
    case "easy":
      return <SproutIcon className="size-3.5" aria-hidden="true" />;
    case "medium":
      return <LayersIcon className="size-3.5" aria-hidden="true" />;
    case "hard":
      return <FlameIcon className="size-3.5" aria-hidden="true" />;
  }
}

function DailyWordConnectionsStage({
  puzzleDate,
  stage,
  continueLabel,
  onStageComplete,
}: {
  readonly puzzleDate: CivilDate;
  readonly stage: DailyWordConnectionsStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          صنّف الكلمات إلى أربع مجموعات مترابطة (الحدّ المسموح به{" "}
          <bdi className="tabular-nums">{stage.maxMistakes}</bdi> أخطاء).
        </p>
        <DifficultyLegend />
      </div>
      <WordConnectionsBoard
        puzzle={stage.puzzle}
        puzzleDate={puzzleDate}
        maxMistakes={stage.maxMistakes}
        continueLabel={continueLabel}
        onContinue={(attempt, timeMs) =>
          onStageComplete({
            stageIndex: stage.stageIndex,
            game: "word_connections",
            difficulty: stage.difficulty,
            passed: attempt.status === "won",
            mistakes: attempt.mistakes,
            timeMs,
          })
        }
      />
    </div>
  );
}

function DailyMatrixStage({
  stage,
  continueLabel,
  onStageComplete,
}: {
  readonly stage: DailyMatrixStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [phase, setPhase] = useState<"ready" | "reveal" | "input" | "resolved">(
    "ready",
  );
  const [selection, setSelection] = useState<readonly number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [passed, setPassed] = useState(false);
  const [retryNotice, setRetryNotice] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const [finishedMs, setFinishedMs] = useState(0);

  const activePattern = stage.patterns[attemptIndex] ?? stage.patterns[0]!;

  useEffect(() => {
    if (phase !== "reveal") {
      return;
    }
    const timer = window.setTimeout(() => setPhase("input"), MATRIX_REVEAL_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [phase, attemptIndex]);

  const handleTileToggle = (index: number) => {
    if (phase !== "input") {
      return;
    }

    const nextSelection = selection.includes(index)
      ? selection.filter((tile) => tile !== index)
      : [...selection, index];

    if (nextSelection.length < activePattern.length) {
      setSelection(nextSelection);
      return;
    }

    const matched = isMatrixPatternMatch(activePattern, nextSelection);
    if (matched) {
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(true);
      setPhase("resolved");
      return;
    }

    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    if (attemptIndex + 1 < stage.maxAttempts) {
      setAttemptIndex(attemptIndex + 1);
      setSelection([]);
      setRetryNotice(true);
      setPhase("reveal");
    } else {
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(false);
      setPhase("resolved");
    }
  };

  if (phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          راقب <bdi className="tabular-nums">{stage.litCount}</bdi> بلاطات مضيئة على
          شبكة{" "}
          <bdi className="tabular-nums">
            {stage.gridSize}×{stage.gridSize}
          </bdi>{" "}
          لمدّة ثانيتين، ثم أعد تحديدها (متاح{" "}
          <bdi className="tabular-nums">{stage.maxAttempts}</bdi> محاولات).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction(startedAtRef);
            setPhase("reveal");
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          ابدأ العرض
        </Button>
      </div>
    );
  }

  if (phase === "resolved") {
    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={passed ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {passed ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <XCircleIcon aria-hidden="true" />
          )}
          {passed ? "أحسنت! تذكّرت النمط بدقّة" : "انتهت محاولات هذه المرحلة"}
        </Badge>
        <MatrixGrid
          mode="reveal"
          gridSize={stage.gridSize}
          litIndices={activePattern}
          className="mx-auto w-full max-w-64 sm:max-w-80"
          aria-label="النمط الصحيح"
        />
        <Button
          type="button"
          size="lg"
          className="h-11 w-full sm:mx-auto sm:max-w-sm"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "matrix",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: finishedMs,
            })
          }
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
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          المحاولة <bdi className="tabular-nums">{attemptIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.maxAttempts}</bdi>
        </span>
        <span aria-live="polite">
          {phase === "reveal"
            ? "احفظ مواضع البلاطات المضيئة…"
            : `اختر ${stage.litCount} بلاطات (${selection.length}/${stage.litCount})`}
        </span>
      </div>

      {retryNotice && phase === "reveal" && (
        <p role="status" className="text-center text-xs text-destructive">
          اختيار غير مطابق — راقب النمط الجديد.
        </p>
      )}

      {phase === "reveal" ? (
        <MatrixGrid
          mode="reveal"
          gridSize={stage.gridSize}
          litIndices={activePattern}
          className="mx-auto w-full max-w-64 sm:max-w-80"
        />
      ) : (
        <MatrixGrid
          mode="input"
          gridSize={stage.gridSize}
          selection={selection}
          onTileToggle={handleTileToggle}
          className="mx-auto w-full max-w-64 sm:max-w-80"
        />
      )}
    </div>
  );
}

function DailySudokuStageView({
  stage,
  continueLabel,
  finishPending,
  onStageComplete,
}: {
  readonly stage: DailySudokuStage;
  readonly continueLabel: string;
  readonly finishPending: boolean;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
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
                  متبقّى <bdi className="tabular-nums">{remainingCells}</bdi> خانة فارغة.
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4">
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
              onStageComplete({
                stageIndex: stage.stageIndex,
                game: "sudoku",
                difficulty: stage.difficulty,
                passed: false,
                mistakes,
                timeMs: measureElapsedMs(startedAtRef),
              })
            }
          >
            <SkipForwardIcon data-icon="inline-start" aria-hidden="true" />
            تخطّي المرحلة ({continueLabel})
          </Button>
        </div>
      </div>
    </div>
  );
}

function DailyLogicStageView({
  stage,
  continueLabel,
  finishPending,
  onStageComplete,
}: {
  readonly stage: DailyLogicStage;
  readonly continueLabel: string;
  readonly finishPending: boolean;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}) {
  const [board, setBoard] = useState<LogicGridBoardState>(() =>
    createLogicBoardState({
      id: stage.puzzleId,
      size: stage.size,
      payload: stage.payload,
    }),
  );
  const [mistakes, setMistakes] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const hints = evaluateLogicBoardHints(board);
  const mapping = extractLogicPrimaryMapping(board);
  const progress = countLogicPrimaryProgress(board);
  const remainingMatches = progress.total - progress.completed;
  const conflictingCellSet = new Set(hints.allConflictingCells);
  const solvedPairSet = new Set(hints.solvedPairKeys);
  const pairs = listLogicCategoryPairs(board.size);

  const handleSubmit = async () => {
    if (mapping === null || verifying || finishPending) {
      return;
    }

    if (!isLogicBoardValidComplete(board)) {
      setMistakes((count) => count + 1);
      setErrorMessage("الربط الحالي يخالف أحد المعطيات أو يحتوي تعارضًا بين الجداول.");
      return;
    }

    setVerifying(true);
    setErrorMessage(null);
    try {
      const valid = await verifyDailyStage({
        game: "logic_grid",
        stageIndex: stage.stageIndex,
        difficulty: stage.difficulty,
        mapping,
      });

      if (!valid) {
        setMistakes((count) => count + 1);
        setErrorMessage("الربط غير مطابق للحل الصحيح. راجع الجداول وحاول مجددًا.");
        return;
      }

      onStageComplete({
        stageIndex: stage.stageIndex,
        game: "logic_grid",
        difficulty: stage.difficulty,
        passed: true,
        mistakes,
        timeMs: measureElapsedMs(startedAtRef),
        logicSolution: mapping,
      });
    } catch {
      setErrorMessage("تعذّر التحقّق من الحل الآن. أعد المحاولة.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm font-medium leading-relaxed text-foreground">
        {stage.title} (
        <bdi className="tabular-nums">
          {stage.size}×{stage.size}
        </bdi>
        ) — استنتج الارتباط الصحيح بين الفئات.
      </p>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
          <LogicCluesList
            clues={board.clues}
            violatedIndices={hints.violatedClueIndices}
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            انقر على أي خانة للتبديل بين: غير محدّد ← نعم (<bdi>✓</bdi>) ← لا (
            <bdi>✕</bdi>).
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {pairs.map(({ catA, catB }) => {
            const key = logicPairKey(catA, catB);
            return (
              <LogicPairTable
                key={key}
                size={board.size}
                catA={catA}
                catB={catB}
                categoryA={board.categories[catA]!}
                categoryB={board.categories[catB]!}
                grid={board.tables[key] ?? []}
                conflictingCells={conflictingCellSet}
                isPairSolved={solvedPairSet.has(key)}
                disabled={verifying || finishPending}
                onToggleCell={(itemA, itemB) => {
                  noteInteraction(startedAtRef);
                  setErrorMessage(null);
                  setBoard((current) =>
                    toggleLogicBoardCell(current, catA, itemA, catB, itemB),
                  );
                }}
              />
            );
          })}

          <p className="text-center text-sm text-muted-foreground" aria-live="polite">
            {mapping !== null ? (
              "الجداول الأساسية مكتملة — جاهز للتحقّق."
            ) : (
              <>
                متبقّى <bdi className="tabular-nums">{remainingMatches}</bdi> ارتباطات
                لإكمال الحل.
              </>
            )}
          </p>

          {errorMessage !== null && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{errorMessage}</AlertTitle>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={board.history.length === 0 || verifying || finishPending}
                onClick={() => setBoard((current) => undoLogicBoardMove(current))}
                className="h-11 flex-1"
              >
                <Undo2Icon data-icon="inline-start" aria-hidden="true" />
                تراجع
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!hasLogicBoardEdits(board) || verifying || finishPending}
                onClick={() => setBoard((current) => resetLogicBoard(current))}
                className="h-11 flex-1"
              >
                <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
                إعادة الضبط
              </Button>
            </div>
            <Button
              type="button"
              size="lg"
              disabled={mapping === null || verifying || finishPending}
              onClick={() => void handleSubmit()}
              className="h-11 w-full"
            >
              {(verifying || finishPending) && (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              )}
              تحقّق ومتابعة
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={verifying || finishPending}
              className="min-h-11 self-center px-3 text-sm text-muted-foreground"
              onClick={() =>
                onStageComplete({
                  stageIndex: stage.stageIndex,
                  game: "logic_grid",
                  difficulty: stage.difficulty,
                  passed: false,
                  mistakes,
                  timeMs: measureElapsedMs(startedAtRef),
                })
              }
            >
              <SkipForwardIcon data-icon="inline-start" aria-hidden="true" />
              تخطّي المرحلة ({continueLabel})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface NBackRunState {
  readonly phase: "ready" | "playing" | "resolved";
  readonly stepIndex: number;
  readonly responses: readonly (NBackChoice | null)[];
}

function DailyNBackStageView({
  stage,
  continueLabel,
  onStageComplete,
}: {
  readonly stage: DailyNBackStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}) {
  const [run, setRun] = useState<NBackRunState>(() => ({
    phase: "ready",
    stepIndex: 0,
    responses: Array.from({ length: stage.stepCount }, () => null),
  }));
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (run.phase !== "playing") {
      return;
    }

    const timer = window.setTimeout(() => {
      setRun((current) => {
        if (current.phase !== "playing") {
          return current;
        }
        if (current.stepIndex + 1 < stage.stepCount) {
          return { ...current, stepIndex: current.stepIndex + 1 };
        }
        return { ...current, phase: "resolved" };
      });
    }, NBACK_STEP_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [run.phase, run.stepIndex, stage.stepCount]);

  const isWarmup = run.stepIndex < stage.level;
  const currentChoice = run.responses[run.stepIndex] ?? null;

  const choose = useCallback(
    (choice: NBackChoice) => {
      if (isWarmup || currentChoice !== null) {
        return;
      }
      setRun((current) => {
        const nextResponses = [...current.responses];
        nextResponses[current.stepIndex] = choice;
        return { ...current, responses: nextResponses };
      });
    },
    [currentChoice, isWarmup],
  );

  useEffect(() => {
    if (run.phase !== "playing" || isWarmup || currentChoice !== null) {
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
        choose("match");
      } else if (event.key === "2") {
        event.preventDefault();
        choose("no_match");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [choose, currentChoice, isWarmup, run.phase]);

  if (run.phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          جولة{" "}
          <bdi className="tabular-nums font-medium text-foreground">
            {stage.level}-Back
          </bdi>{" "}
          من <bdi className="tabular-nums">{stage.stepCount}</bdi> خطوة: حدّد متى يطابق
          الحرف الظاهر الحرف قبل <bdi className="tabular-nums">{stage.level}</bdi>{" "}
          خطوات. يتطلّب الاجتياز دقّة{" "}
          <bdi className="tabular-nums">{stage.passAccuracy}%</bdi> على الأقل.
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction(startedAtRef);
            setRun((current) => ({ ...current, phase: "playing" }));
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          ابدأ الجولة
        </Button>
      </div>
    );
  }

  if (run.phase === "resolved") {
    const decisions = stage.stepCount - stage.level;
    let correct = 0;
    for (let index = stage.level; index < stage.stepCount; index += 1) {
      const expected: NBackChoice =
        stage.sequence[index] === stage.sequence[index - stage.level]
          ? "match"
          : "no_match";
      if (run.responses[index] === expected) {
        correct += 1;
      }
    }
    const accuracy = Math.round((correct * 100) / Math.max(1, decisions));
    const mistakes = Math.max(0, decisions - correct);
    const passed = accuracy >= stage.passAccuracy;

    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={passed ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {passed ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <XCircleIcon aria-hidden="true" />
          )}
          {passed ? "اجتزت المرحلة بنجاح" : "لم تصل إلى الدقّة المطلوبة"}
        </Badge>
        <p className="text-sm leading-relaxed text-muted-foreground">
          الدقّة المحقّقة:{" "}
          <bdi className="tabular-nums font-semibold text-foreground">{accuracy}%</bdi>{" "}
          (<bdi className="tabular-nums">{correct}</bdi> من{" "}
          <bdi className="tabular-nums">{decisions}</bdi> قرارًا — المطلوب{" "}
          <bdi className="tabular-nums">{stage.passAccuracy}%</bdi>).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "n_back",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: measureElapsedMs(startedAtRef),
            })
          }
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

  const currentLetter = stage.sequence[run.stepIndex]!;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <bdi className="tabular-nums">{stage.level}-Back</bdi>
        <span>
          الخطوة <bdi className="tabular-nums">{run.stepIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.stepCount}</bdi>
        </span>
      </div>

      <div className="mx-auto flex size-36 items-center justify-center rounded-2xl border bg-card shadow-xs sm:size-44">
        <span className="text-6xl font-bold leading-none text-foreground sm:text-7xl">
          {currentLetter}
        </span>
        <span className="sr-only">{NBACK_SYMBOL_NAMES[currentLetter]}</span>
      </div>

      {isWarmup ? (
        <p className="text-center text-sm text-muted-foreground" aria-live="polite">
          احفظ الحرف… تبدأ المقارنة بعد{" "}
          <bdi className="tabular-nums">{stage.level - run.stepIndex}</bdi>
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            className="h-12 justify-center px-4 sm:justify-between"
            onClick={() => choose("match")}
          >
            <span>تطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">1</bdi>
            </kbd>
          </Button>
          <Button
            type="button"
            size="lg"
            variant={currentChoice === "no_match" ? "default" : "outline"}
            disabled={currentChoice !== null}
            className="h-12 justify-center px-4 sm:justify-between"
            onClick={() => choose("no_match")}
          >
            <span>لا تطابق</span>
            <kbd className="hidden rounded border border-current/25 px-1.5 py-0.5 text-xs font-medium sm:inline-flex">
              <bdi className="tabular-nums">2</bdi>
            </kbd>
          </Button>
        </div>
      )}
    </div>
  );
}

function DailyReverseRecallStageView({
  stage,
  continueLabel,
  onStageComplete,
}: {
  readonly stage: DailyReverseRecallStage;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
}) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [phase, setPhase] = useState<"ready" | "display" | "input" | "resolved">(
    "ready",
  );
  const [input, setInput] = useState<ReverseRecallDigit[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [passed, setPassed] = useState(false);
  const [retryNotice, setRetryNotice] = useState(false);
  const [finishedMs, setFinishedMs] = useState(0);
  const startedAtRef = useRef<number | null>(null);

  const sequence = (stage.sequences[attemptIndex] ??
    stage.sequences[0]!) as readonly ReverseRecallDigit[];
  const displayDurationMs = getReverseRecallDisplayMs(stage.length);

  useEffect(() => {
    if (phase !== "display") {
      return;
    }
    const timer = window.setTimeout(() => setPhase("input"), displayDurationMs);
    return () => window.clearTimeout(timer);
  }, [phase, attemptIndex, displayDurationMs]);

  const handleDigit = useCallback(
    (digit: ReverseRecallDigit) => {
      if (phase !== "input") {
        return;
      }
      setInput((current) =>
        current.length >= stage.length ? current : [...current, digit],
      );
    },
    [phase, stage.length],
  );

  const handleSubmit = useCallback(() => {
    if (phase !== "input" || input.length !== stage.length) {
      return;
    }

    if (isReverseRecallMatch(sequence, input)) {
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(true);
      setPhase("resolved");
      return;
    }

    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    if (attemptIndex + 1 < stage.maxAttempts) {
      setAttemptIndex(attemptIndex + 1);
      setInput([]);
      setRetryNotice(true);
      setPhase("ready");
    } else {
      setFinishedMs(measureElapsedMs(startedAtRef));
      setPassed(false);
      setPhase("resolved");
    }
  }, [attemptIndex, input, mistakes, phase, sequence, stage.length, stage.maxAttempts]);

  useEffect(() => {
    if (phase !== "input") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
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

      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        handleDigit(Number(event.key) as ReverseRecallDigit);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setInput((current) => current.slice(0, -1));
      } else if (event.key === "Escape") {
        event.preventDefault();
        setInput([]);
      } else if (
        event.key === "Enter" &&
        input.length === stage.length &&
        !(target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement)
      ) {
        event.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleDigit, handleSubmit, input.length, phase, stage.length]);

  if (phase === "ready") {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        {retryNotice && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>إدخال غير صحيح — استعد للمحاولة التالية</AlertTitle>
          </Alert>
        )}
        <p className="text-sm leading-relaxed text-muted-foreground">
          احفظ تسلسلًا من <bdi className="tabular-nums">{stage.length}</bdi> أرقام، ثم
          أعد إدخاله بالترتيب المعكوس (المحاولة{" "}
          <bdi className="tabular-nums">{attemptIndex + 1}</bdi> من{" "}
          <bdi className="tabular-nums">{stage.maxAttempts}</bdi>).
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 self-start"
          onClick={() => {
            noteInteraction(startedAtRef);
            setRetryNotice(false);
            setPhase("display");
          }}
        >
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          اعرض الأرقام
        </Button>
      </div>
    );
  }

  if (phase === "resolved") {
    const expectedReversed = [...sequence].reverse();
    return (
      <div className="flex flex-col gap-4">
        <Badge
          variant={passed ? "secondary" : "destructive"}
          className="h-7 self-start px-3 text-sm"
        >
          {passed ? (
            <CheckCircle2Icon aria-hidden="true" />
          ) : (
            <XCircleIcon aria-hidden="true" />
          )}
          {passed ? "أحسنت! تسلسل عكسي صحيح" : "انتهت محاولات هذه المرحلة"}
        </Badge>
        <p className="text-sm text-muted-foreground">
          الإجابة الصحيحة (معكوسة):{" "}
          <bdi dir="ltr" className="tabular-nums font-semibold text-foreground">
            {expectedReversed.join(" ")}
          </bdi>
        </p>
        <Button
          type="button"
          size="lg"
          className="h-11 w-full"
          onClick={() =>
            onStageComplete({
              stageIndex: stage.stageIndex,
              game: "reverse_recall",
              difficulty: stage.difficulty,
              passed,
              mistakes,
              timeMs: finishedMs,
            })
          }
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

  if (phase === "display") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-6">
        <p className="text-xs text-muted-foreground">
          احفظ التسلسل من اليسار إلى اليمين
        </p>
        <div
          dir="ltr"
          className="flex flex-wrap items-center justify-center gap-3 text-4xl font-bold tracking-normal tabular-nums"
        >
          {sequence.map((digit, index) => (
            <span
              key={index}
              className="flex size-12 items-center justify-center rounded-lg border bg-background"
            >
              {digit}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <EyeOffIcon className="size-4" aria-hidden="true" />
        <span>أدخل التسلسل بالترتيب المعكوس</span>
      </div>

      <div
        dir="ltr"
        className="flex min-h-14 items-center justify-center gap-2 rounded-xl border bg-card px-4 py-3 text-2xl font-bold tabular-nums"
      >
        {Array.from({ length: stage.length }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex size-10 items-center justify-center rounded-md border",
              input[index] !== undefined
                ? "border-primary bg-primary/10 text-foreground"
                : "border-dashed text-muted-foreground",
            )}
          >
            {input[index] !== undefined ? input[index] : "•"}
          </span>
        ))}
      </div>

      <div dir="ltr" className="grid grid-cols-3 gap-2">
        {REVERSE_RECALL_DIGITS.slice(1).map((digit) => (
          <Button
            key={digit}
            type="button"
            variant="outline"
            size="lg"
            className="h-12 text-lg tabular-nums"
            onClick={() => handleDigit(digit)}
          >
            {digit}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12"
          onClick={() => setInput([])}
          disabled={input.length === 0}
        >
          مسح
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12 text-lg tabular-nums"
          onClick={() => handleDigit(0)}
        >
          0
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12"
          onClick={() => setInput((current) => current.slice(0, -1))}
          disabled={input.length === 0}
          aria-label="حذف رقم"
        >
          <DeleteIcon aria-hidden="true" />
        </Button>
      </div>

      <Button
        type="button"
        size="lg"
        className="h-11 w-full"
        disabled={input.length !== stage.length}
        onClick={handleSubmit}
      >
        تحقّق
      </Button>

      <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
        يمكنك كتابة الأرقام مباشرة من لوحة المفاتيح والضغط على <bdi>Enter</bdi> للتحقّق.
      </p>
    </div>
  );
}

/**
 * Interactive dispatcher for one active stage (1–6) of the daily gauntlet.
 */
export function DailyStageRunner({
  puzzleDate,
  stage,
  isLastStage,
  finishPending = false,
  onStageComplete,
}: StageRunnerProps) {
  const continueLabel = getContinueLabel(isLastStage);
  const gameTitle = DAILY_STAGE_GAME_LABELS[stage.game];

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">
            المرحلة <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>
          </span>
          <h2 className="text-xl font-bold leading-snug text-foreground">
            {stage.game === "n_back" ? <bdi>{gameTitle}</bdi> : gameTitle}
          </h2>
        </div>
        <DailyDifficultyBadge difficulty={stage.difficulty} />
      </div>

      <div className="sr-only">
        <DifficultyHeaderIcon difficulty={stage.difficulty} />
        {DAILY_STAGE_DIFFICULTY_LABELS[stage.difficulty]}
      </div>

      {stage.game === "word_connections" ? (
        <DailyWordConnectionsStage
          puzzleDate={puzzleDate}
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "matrix" ? (
        <DailyMatrixStage
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "sudoku" ? (
        <DailySudokuStageView
          stage={stage}
          continueLabel={continueLabel}
          finishPending={finishPending}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "logic_grid" ? (
        <DailyLogicStageView
          stage={stage}
          continueLabel={continueLabel}
          finishPending={finishPending}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "n_back" ? (
        <DailyNBackStageView
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : (
        <DailyReverseRecallStageView
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      )}
    </div>
  );
}
