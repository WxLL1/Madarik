"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RotateCcwIcon, TriangleAlertIcon, Undo2Icon } from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { trackGameFinished } from "@/lib/analytics/track-analytics-event";
import { playPuzzleCue } from "@/lib/audio/puzzle-sound";
import {
  GamePostError,
  getGamePostMessage,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { LogicCatalogItem, LogicNextPuzzle } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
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
import { useElapsedTimer } from "@/lib/hooks/use-elapsed-timer";
import { useLogicSubmit } from "@/lib/logic/use-logic-submit";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { LogicCluesList } from "./logic-clues-list";
import { LogicPairTable } from "./logic-pair-table";
import { LogicPuzzlePicker } from "./logic-puzzle-picker";

export interface CompletedLogicResult {
  readonly puzzleId: number;
  readonly title: string;
  readonly size: LogicGridSize;
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
  readonly mapping: number[][] | null;
}

type PendingLogicConfirm =
  | { readonly type: "reset" }
  | { readonly type: "size"; readonly size: LogicGridSize | null }
  | { readonly type: "puzzle"; readonly item: LogicCatalogItem }
  | { readonly type: "random" };

interface LogicPlayableBoardProps {
  readonly puzzle: LogicNextPuzzle;
  readonly repeat: boolean;
  readonly catalog: readonly LogicCatalogItem[];
  readonly activeSizeFilter: LogicGridSize | null;
  readonly signedIn: boolean;
  readonly switchingPuzzle: boolean;
  readonly onSelectSizeFilter: (size: LogicGridSize | null) => void;
  readonly onSelectPuzzle: (item: LogicCatalogItem) => void;
  readonly onPickRandom: () => void;
  readonly onComplete: (result: CompletedLogicResult) => void;
}

/**
 * Interactive session for one Logic Grid puzzle. Keyed on (puzzle.id, round)
 * so switching puzzles resets board state and timing cleanly without effects.
 */
export function LogicPlayableBoard({
  puzzle,
  repeat,
  catalog,
  activeSizeFilter,
  signedIn,
  switchingPuzzle,
  onSelectSizeFilter,
  onSelectPuzzle,
  onPickRandom,
  onComplete,
}: LogicPlayableBoardProps) {
  const [board, setBoard] = useState<LogicGridBoardState>(() =>
    createLogicBoardState({
      id: puzzle.id,
      size: puzzle.size,
      payload: puzzle.payload,
    }),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingLogicConfirm | null>(
    null,
  );
  const { noteInteraction, measureElapsedMs } = useElapsedTimer();
  const submit = useLogicSubmit();

  const updateBoard = (next: LogicGridBoardState) => {
    setValidationError(null);
    if (submit.isError) {
      submit.reset();
    }
    setBoard(next);
  };

  const handleUndo = () => {
    noteInteraction();
    playPuzzleCue("tap");
    updateBoard(undoLogicBoardMove(board));
  };

  const executeReset = () => {
    noteInteraction();
    playPuzzleCue("deselect");
    updateBoard(resetLogicBoard(board));
  };

  const {
    hints,
    mapping,
    remainingMatches,
    hasAnyConflict,
    conflictingCellSet,
    solvedPairSet,
  } = useMemo(() => {
    const computedHints = evaluateLogicBoardHints(board);
    const computedMapping = extractLogicPrimaryMapping(board);
    const primaryProgress = countLogicPrimaryProgress(board);
    return {
      hints: computedHints,
      mapping: computedMapping,
      remainingMatches: primaryProgress.total - primaryProgress.completed,
      hasAnyConflict:
        computedHints.violatedClueIndices.length > 0 ||
        computedHints.structuralConflictingCells.length > 0 ||
        computedHints.crossInconsistentCells.length > 0,
      conflictingCellSet: new Set(computedHints.allConflictingCells),
      solvedPairSet: new Set(computedHints.solvedPairKeys),
    };
  }, [board]);
  const pairs = useMemo(() => listLogicCategoryPairs(board.size), [board.size]);
  const hasEdits = hasLogicBoardEdits(board);

  const handleToggleCell = (
    catA: number,
    itemA: number,
    catB: number,
    itemB: number,
  ) => {
    noteInteraction();
    const next = toggleLogicBoardCell(board, catA, itemA, catB, itemB);
    const nextHints = evaluateLogicBoardHints(next);
    playPuzzleCue(
      nextHints.allConflictingCells.length > conflictingCellSet.size
        ? "conflict"
        : "tap",
    );
    updateBoard(next);
  };

  const requestReset = () => {
    if (!hasEdits || submit.isPending) {
      return;
    }
    setPendingConfirm({ type: "reset" });
  };

  const requestSizeFilter = (nextSize: LogicGridSize | null) => {
    if (hasEdits) {
      setPendingConfirm({ type: "size", size: nextSize });
      return;
    }
    onSelectSizeFilter(nextSize);
  };

  const requestSelectPuzzle = (item: LogicCatalogItem) => {
    if (hasEdits && item.id !== puzzle.id) {
      setPendingConfirm({ type: "puzzle", item });
      return;
    }
    onSelectPuzzle(item);
  };

  const requestPickRandom = () => {
    if (hasEdits) {
      setPendingConfirm({ type: "random" });
      return;
    }
    onPickRandom();
  };

  const handleConfirmDiscard = () => {
    if (pendingConfirm === null) {
      return;
    }
    const action = pendingConfirm;
    setPendingConfirm(null);
    if (action.type === "reset") {
      executeReset();
      return;
    }
    if (action.type === "size") {
      onSelectSizeFilter(action.size);
      return;
    }
    if (action.type === "puzzle") {
      onSelectPuzzle(action.item);
      return;
    }
    onPickRandom();
  };

  const handleSubmit = () => {
    if (mapping === null) {
      return;
    }

    if (!isLogicBoardValidComplete(board)) {
      playPuzzleCue("mistake");
      setValidationError(
        "الربط الحالي يخالف أحد المعطيات أو يحتوي تعارضًا بين الجداول. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    const elapsedMs = measureElapsedMs();

    if (!signedIn) {
      playPuzzleCue("win");
      trackGameFinished({
        game: "logic_grid",
        signedIn: false,
        result: "won",
        timeMs: elapsedMs,
        mode: String(board.size),
      });
      markPwaGameCompleted();
      onComplete({
        puzzleId: board.puzzleId,
        title: puzzle.payload.title,
        size: board.size,
        elapsedMs,
        summary: null,
        mapping,
      });
      return;
    }

    submit.mutate(
      { puzzle_id: board.puzzleId, mapping },
      {
        onSuccess: (summary) => {
          playPuzzleCue("win");
          trackGameFinished({
            game: "logic_grid",
            signedIn: true,
            result: "won",
            timeMs: elapsedMs,
            mode: String(board.size),
          });
          markPwaGameCompleted();
          onComplete({
            puzzleId: board.puzzleId,
            title: puzzle.payload.title,
            size: board.size,
            elapsedMs,
            summary,
            mapping,
          });
        },
        onError: () => {
          playPuzzleCue("mistake");
        },
      },
    );
  };

  const submitFailureCode: GamePostErrorCode | null =
    submit.isError && submit.error instanceof GamePostError ? submit.error.code : null;

  return (
    <>
      <LogicPuzzlePicker
        activePuzzleId={puzzle.id}
        activePuzzleTitle={puzzle.payload.title}
        activeSizeFilter={activeSizeFilter}
        catalog={catalog}
        signedIn={signedIn}
        disabled={submit.isPending || switchingPuzzle}
        onSelectSizeFilter={requestSizeFilter}
        onSelectPuzzle={requestSelectPuzzle}
        onPickRandom={requestPickRandom}
      />

      {repeat && (
        <p
          role="status"
          className="rounded-lg border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          سبق أن حللتَ هذا اللغز؛ يمكنك إعادته للتمرين في أي وقت.
        </p>
      )}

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
          <div className="flex flex-col gap-4">
            {pairs.map(({ catA, catB }) => {
              const key = logicPairKey(catA, catB);
              const grid = board.tables[key] ?? [];
              return (
                <LogicPairTable
                  key={key}
                  size={board.size}
                  catA={catA}
                  catB={catB}
                  categoryA={board.categories[catA]!}
                  categoryB={board.categories[catB]!}
                  grid={grid}
                  conflictingCells={conflictingCellSet}
                  isPairSolved={solvedPairSet.has(key)}
                  disabled={submit.isPending}
                  onToggleCell={(itemA, itemB) =>
                    handleToggleCell(catA, itemA, catB, itemB)
                  }
                />
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            {hasAnyConflict ? (
              <p
                role="status"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm leading-relaxed text-destructive"
              >
                {hints.violatedClueIndices.length > 0 ? (
                  <>
                    تعارض مع{" "}
                    <bdi className="tabular-nums">
                      {hints.violatedClueIndices.length}
                    </bdi>{" "}
                    من المعطيات أو في اختيارات الجداول — راجع الخانات المُعلّمة.
                  </>
                ) : (
                  "يوجد تعارض في اختيارات الجداول — راجع الخانات المُعلّمة."
                )}
              </p>
            ) : (
              <p
                aria-live="polite"
                className="text-center text-sm leading-relaxed text-muted-foreground"
              >
                {mapping !== null ? (
                  "الجداول الأساسية مكتملة — جاهز للإرسال."
                ) : (
                  <>
                    متبقّى <ArabicCount count={remainingMatches} unit="match" /> في
                    الجداول الأساسية لإكمال الحل.
                  </>
                )}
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
                      <Link href="/signin?next=/logic-grid" className="underline">
                        تسجيل الدخول
                      </Link>
                    </>
                  )}
                </AlertTitle>
              </Alert>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={board.history.length === 0 || submit.isPending}
                onClick={handleUndo}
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
                disabled={!hasEdits || submit.isPending}
                onClick={requestReset}
                className="h-11 flex-1"
              >
                <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
                إعادة الضبط
              </Button>
            </div>

            <Button
              type="button"
              size="lg"
              disabled={mapping === null || submit.isPending}
              onClick={handleSubmit}
              className="h-11 w-full"
            >
              {submit.isPending && (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              )}
              {submitFailureCode !== null ? "أعد إرسال الحل" : "إرسال الحل"}
            </Button>
          </div>
        </div>
      </div>

      <ConfirmActionDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.type === "reset" ? "إعادة ضبط الجدول؟" : "تبديل اللغز الحالي؟"
        }
        description={
          pendingConfirm?.type === "reset"
            ? "سيُمسح ما أدخلته في هذا اللغز الحالي، ولا يمكن التراجع عن ذلك."
            : "لديك اختيارات غير مرسلة في هذا اللغز، وسيؤدي الانتقال إلى فقدانها."
        }
        confirmLabel={
          pendingConfirm?.type === "reset" ? "إعادة الضبط" : "نعم، بدّل اللغز"
        }
        confirmVariant="destructive"
        onOpenChange={(open) => {
          if (!open) {
            setPendingConfirm(null);
          }
        }}
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
