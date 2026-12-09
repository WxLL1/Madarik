"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  PuzzleIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react";
import Link from "next/link";

import { ArabicCount } from "@/components/arabic-count";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { HowToPlayDialog } from "@/components/how-to-play-dialog";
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
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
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
import { requestGuestStartToken } from "@/lib/hooks/use-guest-claim-flow";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { getLogicFetchMessage, LogicFetchError } from "@/lib/logic/fetch-logic-next";
import { useLogicNext } from "@/lib/logic/use-logic-next";
import { useLogicSubmit } from "@/lib/logic/use-logic-submit";
import { LogicCluesList } from "./logic-clues-list";
import { LogicPairTable } from "./logic-pair-table";
import { LogicPuzzlePicker } from "./logic-puzzle-picker";
import { LogicResultState } from "./logic-result-state";
import { LogicSurface } from "./logic-surface";

interface CompletedLogicResult {
  readonly puzzleId: number;
  readonly title: string;
  readonly size: LogicGridSize;
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
  readonly mapping: number[][] | null;
}

function noteFirstInteraction(startedAtRef: { current: number | null }): void {
  if (startedAtRef.current === null) {
    startedAtRef.current = Date.now();
  }
}

function LogicHeader({
  title,
  size,
  headingAs = "h1",
  showGuide = true,
}: {
  readonly title?: string;
  readonly size?: LogicGridSize;
  readonly headingAs?: "h1" | "h2";
  readonly showGuide?: boolean;
}) {
  const Heading = headingAs;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Heading className="text-2xl font-bold leading-snug">
            الألغاز المنطقية
          </Heading>
          {size !== undefined && (
            <Badge variant="secondary" className="tabular-nums">
              <bdi>
                {size}×{size}
              </bdi>
            </Badge>
          )}
        </div>
        {showGuide && <HowToPlayDialog game="logic_grid" />}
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
      <div className="grid grid-cols-3 gap-2 sm:max-w-sm" aria-hidden="true">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
      <div
        className="grid min-h-80 grid-cols-1 gap-5 lg:min-h-[42rem] lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start lg:gap-6"
        aria-hidden="true"
      >
        <Skeleton className="h-72 w-full rounded-xl" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل اللغز المنطقي…</p>
    </>
  );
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
function LogicPlayableBoard({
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
  const startedAtRef = useRef<number | null>(null);
  const submit = useLogicSubmit();

  const updateBoard = (next: LogicGridBoardState) => {
    setValidationError(null);
    if (submit.isError) {
      submit.reset();
    }
    setBoard(next);
  };

  const handleUndo = () => {
    noteFirstInteraction(startedAtRef);
    playPuzzleCue("tap");
    updateBoard(undoLogicBoardMove(board));
  };

  const executeReset = () => {
    noteFirstInteraction(startedAtRef);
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
    noteFirstInteraction(startedAtRef);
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

    const elapsedMs =
      startedAtRef.current === null
        ? 0
        : Math.max(0, Date.now() - startedAtRef.current);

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

export function LogicScreen({
  initialPuzzleId = null,
  hideHeading = false,
}: {
  readonly initialPuzzleId?: number | null;
  readonly hideHeading?: boolean;
} = {}) {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const [sizeFilter, setSizeFilter] = useState<LogicGridSize | null>(null);
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<number | null>(
    initialPuzzleId,
  );
  const [round, setRound] = useState(0);
  const [completedResult, setCompletedResult] = useState<CompletedLogicResult | null>(
    null,
  );

  const query = useLogicNext({
    size: sizeFilter,
    puzzleId: selectedPuzzleId,
    round,
  });
  const startedKeyRef = useRef<string | null>(null);
  const [guestStartTokens, setGuestStartTokens] = useState<Record<string, string>>({});
  const requestedGuestKeysRef = useRef<Set<string>>(new Set());
  const activeLoadedKey =
    query.data !== undefined ? `${query.data.puzzle.id}:${round}` : null;
  const loadedLogicId = query.data?.puzzle.id ?? null;
  const loadedLogicSize = query.data?.puzzle.size ?? null;

  useEffect(() => {
    if (
      completedResult !== null ||
      activeLoadedKey === null ||
      loadedLogicId === null ||
      loadedLogicSize === null
    ) {
      return;
    }
    if (startedKeyRef.current !== activeLoadedKey) {
      startedKeyRef.current = activeLoadedKey;
      trackGameStarted({
        game: "logic_grid",
        signedIn,
        mode: String(loadedLogicSize),
      });
    }

    if (!signedIn && !requestedGuestKeysRef.current.has(activeLoadedKey)) {
      requestedGuestKeysRef.current.add(activeLoadedKey);
      let cancelled = false;
      void requestGuestStartToken({
        game: "logic_grid",
        logic_puzzle_id: loadedLogicId,
      }).then((token) => {
        if (!cancelled && token !== null) {
          setGuestStartTokens((current) => ({
            ...current,
            [activeLoadedKey]: token,
          }));
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeLoadedKey, completedResult, loadedLogicId, loadedLogicSize, signedIn]);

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
    const resultKey = `${completedResult.puzzleId}:${round}`;
    return (
      <LogicResultState
        puzzleId={completedResult.puzzleId}
        title={completedResult.title}
        size={completedResult.size}
        elapsedMs={completedResult.elapsedMs}
        signedIn={signedIn}
        summary={completedResult.summary}
        guestStartToken={guestStartTokens[resultKey] ?? null}
        mapping={completedResult.mapping}
        achievementCatalog={me.data?.achievements}
        onPlayNext={handlePickRandom}
      />
    );
  }

  if (query.isPending) {
    return (
      <LogicSurface wide aria-busy="true" aria-label="الألغاز المنطقية">
        {!hideHeading && <LogicHeader />}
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
          {!hideHeading && <LogicHeader />}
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
        {!hideHeading && <LogicHeader />}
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
  const showInlineHeader = !hideHeading || data.puzzle.id !== initialPuzzleId;

  return (
    <LogicSurface wide aria-label="الألغاز المنطقية">
      {showInlineHeader && (
        <LogicHeader
          title={data.puzzle.payload.title}
          size={data.puzzle.size}
          headingAs={hideHeading ? "h2" : "h1"}
          showGuide={!hideHeading}
        />
      )}
      <LogicPlayableBoard
        key={`${data.puzzle.id}-${round}`}
        puzzle={data.puzzle}
        repeat={data.repeat}
        catalog={data.catalog}
        activeSizeFilter={sizeFilter}
        signedIn={signedIn}
        switchingPuzzle={query.isFetching}
        onSelectSizeFilter={handleSelectSizeFilter}
        onSelectPuzzle={handleSelectPuzzle}
        onPickRandom={handlePickRandom}
        onComplete={setCompletedResult}
      />
    </LogicSurface>
  );
}
