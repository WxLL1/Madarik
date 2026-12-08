"use client";

import { useMemo, useRef, useState } from "react";
import {
  RotateCcwIcon,
  SkipForwardIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { LogicCluesList } from "@/components/logic-grid/logic-clues-list";
import { LogicPairTable } from "@/components/logic-grid/logic-pair-table";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { verifyDailyStage } from "@/lib/daily/verify-daily-stage";
import type { DailyLogicStage, DailyStageOutcome } from "@/lib/game/daily-bundle";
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
import { measureElapsedMs, noteInteraction } from "./stage-timing";

export function DailyLogicStageView({
  stage,
  continueLabel,
  finishPending,
  onStageComplete,
}: {
  readonly stage: DailyLogicStage;
  readonly continueLabel: string;
  readonly finishPending: boolean;
  readonly onStageComplete: (
    outcome: DailyStageOutcome,
    meta?: { readonly skipped?: boolean },
  ) => void;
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

  const { hints, mapping, remainingMatches, conflictingCellSet, solvedPairSet } =
    useMemo(() => {
      const computedHints = evaluateLogicBoardHints(board);
      const computedMapping = extractLogicPrimaryMapping(board);
      const progress = countLogicPrimaryProgress(board);
      return {
        hints: computedHints,
        mapping: computedMapping,
        remainingMatches: progress.total - progress.completed,
        conflictingCellSet: new Set(computedHints.allConflictingCells),
        solvedPairSet: new Set(computedHints.solvedPairKeys),
      };
    }, [board]);
  const pairs = useMemo(() => listLogicCategoryPairs(board.size), [board.size]);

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
            collapsibleOnMobile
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
                متبقّى <ArabicCount count={remainingMatches} unit="match" /> لإكمال الحل.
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
                <Undo2Icon
                  data-icon="inline-start"
                  className="rtl:-scale-x-100"
                  aria-hidden="true"
                />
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
                onStageComplete(
                  {
                    stageIndex: stage.stageIndex,
                    game: "logic_grid",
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
    </div>
  );
}
