"use client";

import { useRef, useState } from "react";
import {
  PuzzleIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react";
import Link from "next/link";

import { GameLeaderboardDialog } from "@/components/leaderboards/game-leaderboard-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  GamePostError,
  getGamePostMessage,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { LogicCatalogItem, LogicNextPuzzle } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid";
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
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { getLogicFetchMessage, LogicFetchError } from "@/lib/logic/fetch-logic-next";
import { useLogicNext } from "@/lib/logic/use-logic-next";
import { useLogicSubmit } from "@/lib/logic/use-logic-submit";
import { LogicCluesList } from "./logic-clues-list";
import { LogicPairTable } from "./logic-pair-table";
import { LogicPuzzlePicker } from "./logic-puzzle-picker";
import { LogicResultState } from "./logic-result-state";
import { LogicSurface } from "./logic-surface";

interface CompletedLogicResult {
  readonly title: string;
  readonly size: LogicGridSize;
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
}

function noteFirstInteraction(startedAtRef: { current: number | null }): void {
  if (startedAtRef.current === null) {
    startedAtRef.current = Date.now();
  }
}

function formatRemainingMatchesPhrase(count: number): string {
  if (count <= 1) {
    return "ارتباط واحد";
  }
  if (count === 2) {
    return "ارتباطان";
  }
  if (count <= 10) {
    return `${count} ارتباطات`;
  }
  return `${count} ارتباطًا`;
}

function LogicHeader({
  title,
  size,
  initialCategory,
  signedIn,
  currentDisplayName,
}: {
  readonly title?: string;
  readonly size?: LogicGridSize;
  readonly initialCategory?: string | null;
  readonly signedIn: boolean;
  readonly currentDisplayName: string | null;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold leading-snug">الألغاز المنطقية</h1>
          {size !== undefined && (
            <Badge variant="secondary" className="tabular-nums">
              <bdi>
                {size}×{size}
              </bdi>
            </Badge>
          )}
        </div>
        <GameLeaderboardDialog
          game="logic_grid"
          initialCategory={size !== undefined ? String(size) : initialCategory}
          currentDisplayName={currentDisplayName}
          signedIn={signedIn}
        />
      </div>
      {title !== undefined ? (
        <p className="text-sm font-medium leading-relaxed text-foreground">
          {title} — استنتج الارتباط الصحيح بين كل فئة والأخرى.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.
        </p>
      )}
    </div>
  );
}

function LogicLoadingBody() {
  return (
    <>
      <div className="grid grid-cols-3 gap-2" aria-hidden="true">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
      <Skeleton className="h-44 w-full rounded-xl" aria-hidden="true" />
      <Skeleton className="h-64 w-full rounded-xl" aria-hidden="true" />
      <p className="sr-only">جارٍ تحميل اللغز المنطقي…</p>
    </>
  );
}

interface LogicPlayableBoardProps {
  readonly puzzle: LogicNextPuzzle;
  readonly repeat: boolean;
  readonly catalog: readonly LogicCatalogItem[];
  readonly activeSizeFilter: LogicGridSize | null;
  readonly signedIn: boolean;
  readonly onSelectSizeFilter: (size: LogicGridSize | null) => void;
  readonly onSelectPuzzle: (item: LogicCatalogItem) => void;
  readonly onPickRandom: () => void;
  readonly onComplete: (result: CompletedLogicResult) => void;
}

/**
 * Interactive session for one Logic Grid puzzle. Keyed on (puzzle.id, round)
 * so switching puzzles resets board state and timing cleanly without effects.
 */
function LogicPlayableBoard({
  puzzle,
  repeat,
  catalog,
  activeSizeFilter,
  signedIn,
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
  const startedAtRef = useRef<number | null>(null);
  const submit = useLogicSubmit();

  const updateBoard = (next: LogicGridBoardState) => {
    setValidationError(null);
    if (submit.isError) {
      submit.reset();
    }
    setBoard(next);
  };

  const handleToggleCell = (
    catA: number,
    itemA: number,
    catB: number,
    itemB: number,
  ) => {
    noteFirstInteraction(startedAtRef);
    updateBoard(toggleLogicBoardCell(board, catA, itemA, catB, itemB));
  };

  const handleUndo = () => {
    noteFirstInteraction(startedAtRef);
    updateBoard(undoLogicBoardMove(board));
  };

  const handleReset = () => {
    noteFirstInteraction(startedAtRef);
    updateBoard(resetLogicBoard(board));
  };

  const hints = evaluateLogicBoardHints(board);
  const mapping = extractLogicPrimaryMapping(board);
  const primaryProgress = countLogicPrimaryProgress(board);
  const remainingMatches = primaryProgress.total - primaryProgress.completed;
  const hasAnyConflict =
    hints.violatedClueIndices.length > 0 ||
    hints.structuralConflictingCells.length > 0 ||
    hints.crossInconsistentCells.length > 0;
  const conflictingCellSet = new Set(hints.allConflictingCells);
  const solvedPairSet = new Set(hints.solvedPairKeys);
  const pairs = listLogicCategoryPairs(board.size);

  const handleSubmit = () => {
    if (mapping === null) {
      return;
    }

    if (!isLogicBoardValidComplete(board)) {
      setValidationError(
        "الربط الحالي يخالف أحد المعطيات أو يحتوي تعارضًا بين الجداول. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    const elapsedMs =
      startedAtRef.current === null
        ? 0
        : Math.max(0, Date.now() - startedAtRef.current);

    if (!signedIn) {
      onComplete({
        title: puzzle.payload.title,
        size: board.size,
        elapsedMs,
        summary: null,
      });
      return;
    }

    submit.mutate(
      { puzzle_id: board.puzzleId, mapping },
      {
        onSuccess: (summary) => {
          onComplete({
            title: puzzle.payload.title,
            size: board.size,
            elapsedMs,
            summary,
          });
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
        disabled={submit.isPending}
        onSelectSizeFilter={onSelectSizeFilter}
        onSelectPuzzle={onSelectPuzzle}
        onPickRandom={onPickRandom}
      />

      {repeat && (
        <p
          role="status"
          className="rounded-lg border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          سبق أن حللتَ هذا اللغز؛ يمكنك إعادته للتمرين في أي وقت.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start">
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
                    متبقّى{" "}
                    <bdi className="tabular-nums">
                      {formatRemainingMatchesPhrase(remainingMatches)}
                    </bdi>{" "}
                    في الجداول الأساسية لإكمال الحل.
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
                <Undo2Icon data-icon="inline-start" aria-hidden="true" />
                تراجع
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!hasLogicBoardEdits(board) || submit.isPending}
                onClick={handleReset}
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
    </>
  );
}

export function LogicScreen() {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = me.data?.profile.displayName ?? user?.name ?? null;
  const [sizeFilter, setSizeFilter] = useState<LogicGridSize | null>(null);
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [completedResult, setCompletedResult] = useState<CompletedLogicResult | null>(
    null,
  );

  const query = useLogicNext({
    size: sizeFilter,
    puzzleId: selectedPuzzleId,
    round,
  });

  const handleSelectSizeFilter = (nextSize: LogicGridSize | null) => {
    if (
      nextSize === sizeFilter &&
      selectedPuzzleId === null &&
      completedResult === null
    ) {
      return;
    }
    setCompletedResult(null);
    setSelectedPuzzleId(null);
    setSizeFilter(nextSize);
  };

  const handleSelectPuzzle = (item: LogicCatalogItem) => {
    setCompletedResult(null);
    if (sizeFilter !== null && sizeFilter !== item.size) {
      setSizeFilter(null);
    }
    setSelectedPuzzleId(item.id);
    setRound((current) => current + 1);
  };

  const handlePickRandom = () => {
    setCompletedResult(null);
    setSelectedPuzzleId(null);
    setRound((current) => current + 1);
  };

  if (completedResult !== null) {
    return (
      <LogicResultState
        title={completedResult.title}
        size={completedResult.size}
        elapsedMs={completedResult.elapsedMs}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        summary={completedResult.summary}
        achievementCatalog={me.data?.achievements}
        onPlayNext={handlePickRandom}
      />
    );
  }

  if (query.isPending) {
    return (
      <LogicSurface aria-busy="true" aria-label="الألغاز المنطقية">
        <LogicHeader
          initialCategory={sizeFilter !== null ? String(sizeFilter) : null}
          signedIn={signedIn}
          currentDisplayName={currentDisplayName}
        />
        <LogicLoadingBody />
      </LogicSurface>
    );
  }

  if (query.isError) {
    const fetchError =
      query.error instanceof LogicFetchError
        ? query.error
        : new LogicFetchError("INTERNAL_ERROR", "");

    if (fetchError.code === "PUZZLE_UNAVAILABLE") {
      return (
        <LogicSurface aria-label="الألغاز المنطقية">
          <LogicHeader
            initialCategory={sizeFilter !== null ? String(sizeFilter) : null}
            signedIn={signedIn}
            currentDisplayName={currentDisplayName}
          />
          <Empty className="flex-1 border">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="size-12">
                <PuzzleIcon aria-hidden="true" className="size-6" />
              </EmptyMedia>
              <EmptyTitle className="text-base font-semibold">
                لا توجد ألغاز منطقية متاحة حاليًا
              </EmptyTitle>
              <EmptyDescription>
                حاول تحديث الصفحة أو العودة لاحقًا للتمرين.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  size="lg"
                  className="h-11 min-w-32"
                  onClick={() => void query.refetch()}
                  disabled={query.isFetching}
                >
                  {query.isFetching ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  أعد المحاولة
                </Button>
                <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                  <Link href="/">الصفحة الرئيسية</Link>
                </Button>
              </div>
            </EmptyContent>
          </Empty>
        </LogicSurface>
      );
    }

    return (
      <LogicSurface aria-label="الألغاز المنطقية">
        <LogicHeader
          initialCategory={sizeFilter !== null ? String(sizeFilter) : null}
          signedIn={signedIn}
          currentDisplayName={currentDisplayName}
        />
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{getLogicFetchMessage(fetchError.code)}</AlertTitle>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {selectedPuzzleId !== null && (
            <Button size="lg" className="h-11 min-w-32" onClick={handlePickRandom}>
              عرض لغز متاح
            </Button>
          )}
          <Button
            variant={selectedPuzzleId !== null ? "outline" : "default"}
            size="lg"
            className="h-11 min-w-32"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            {query.isFetching ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
            )}
            أعد المحاولة
          </Button>
        </div>
      </LogicSurface>
    );
  }

  const data = query.data;

  return (
    <LogicSurface wide aria-label="الألغاز المنطقية">
      <LogicHeader
        title={data.puzzle.payload.title}
        size={data.puzzle.size}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
      />
      <LogicPlayableBoard
        key={`${data.puzzle.id}-${round}`}
        puzzle={data.puzzle}
        repeat={data.repeat}
        catalog={data.catalog}
        activeSizeFilter={sizeFilter}
        signedIn={signedIn}
        onSelectSizeFilter={handleSelectSizeFilter}
        onSelectPuzzle={handleSelectPuzzle}
        onPickRandom={handlePickRandom}
        onComplete={setCompletedResult}
      />
    </LogicSurface>
  );
}
