"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Grid3X3Icon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { ArabicCount } from "@/components/arabic-count";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { clearSudokuSessionCache } from "@/lib/sudoku/clear-sudoku-session-cache";
import {
  getSudokuFetchMessage,
  isStaleSudokuChallengeErrorCode,
  SudokuFetchError,
} from "@/lib/sudoku/fetch-sudoku-next";
import { SUDOKU_NEXT_QUERY_KEY, useSudokuNext } from "@/lib/sudoku/use-sudoku-next";
import { useSudokuSubmit } from "@/lib/sudoku/use-sudoku-submit";
import { SudokuBoard } from "./sudoku-board";
import { SudokuKeypad } from "./sudoku-keypad";
import { SudokuResultState } from "./sudoku-result-state";
import { SudokuSizeSelector } from "./sudoku-size-selector";
import { SudokuSurface } from "./sudoku-surface";

interface CompletedSudokuResult {
  readonly size: SudokuSize;
  readonly elapsedMs: number;
  readonly summary: GameResultSummary | null;
  readonly newlyUnlockedSize: SudokuSize | null;
  readonly challengeToken: string | null;
  readonly solution: readonly number[] | null;
}

const DEFAULT_GUEST_UNLOCKS: SudokuUnlocksSummary = {
  unlocked: { "4": true, "6": false, "9": false },
  solves: { "4": 0, "6": 0, "9": 0 },
  remainingToNext: 3,
};

function noteFirstInteraction(startedAtRef: { current: number | null }): void {
  if (startedAtRef.current === null) {
    startedAtRef.current = Date.now();
  }
}

function SudokuHeader({
  size,
  showNewPuzzle = false,
  onNewPuzzle,
  newPuzzleDisabled = false,
  newPuzzlePending = false,
}: {
  readonly size: SudokuSize;
  readonly showNewPuzzle?: boolean;
  readonly onNewPuzzle?: () => void;
  readonly newPuzzleDisabled?: boolean;
  readonly newPuzzlePending?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold leading-snug">سودوكو</h1>
          <Badge variant="secondary" className="tabular-nums">
            <bdi>
              {size}×{size}
            </bdi>
          </Badge>
        </div>
        {(showNewPuzzle || onNewPuzzle !== undefined) && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={newPuzzleDisabled || onNewPuzzle === undefined}
            onClick={onNewPuzzle}
            className="h-11 shrink-0 px-3"
          >
            {newPuzzlePending ? (
              <Spinner data-icon="inline-start" aria-hidden="true" />
            ) : (
              <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
            )}
            لغز جديد
          </Button>
        )}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.
      </p>
    </div>
  );
}

function SudokuLoadingBody({ size }: { readonly size: SudokuSize }) {
  const keypadColsClass =
    size === 4 ? "grid-cols-4" : size === 6 ? "grid-cols-6" : "grid-cols-5";
  const skeletonCount = size === 9 ? 10 : size;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Skeleton className="aspect-square w-full rounded-lg" aria-hidden="true" />
      <div className="flex flex-col gap-4" aria-hidden="true">
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
        <div className={`grid ${keypadColsClass} gap-2`}>
          {Array.from({ length: skeletonCount }, (_, index) => (
            <Skeleton key={index} className="h-11 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
      <p className="sr-only">جارٍ تحميل لغز سودوكو…</p>
    </div>
  );
}

interface SudokuPlayableBoardProps {
  readonly puzzle: SudokuNextPuzzle;
  readonly unlocks: SudokuUnlocksSummary;
  readonly signedIn: boolean;
  readonly onSelectSize: (size: SudokuSize) => void;
  readonly onNewPuzzle: () => void;
  readonly onSubmittingChange: (pending: boolean) => void;
  readonly onComplete: (result: CompletedSudokuResult) => void;
}

/**
 * Interactive board lifecycle for one fetched puzzle. Keyed on
 * (puzzle.challenge_token, size, round) by the parent so loading a new puzzle
 * resets board state and elapsed timing cleanly without effects.
 */
function SudokuPlayableBoard({
  puzzle,
  unlocks,
  signedIn,
  onSelectSize,
  onNewPuzzle,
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
  const startedAtRef = useRef<number | null>(null);
  const submit = useSudokuSubmit();

  const updateBoard = (next: SudokuBoardState) => {
    setValidationError(null);
    if (submit.isError) {
      submit.reset();
    }
    setBoard(next);
  };

  const handleSelectCell = (index: number) => {
    noteFirstInteraction(startedAtRef);
    setBoard((current) => selectSudokuCell(current, index));
  };

  const handleMoveSelection = (next: SudokuBoardState) => {
    noteFirstInteraction(startedAtRef);
    setBoard(next);
  };

  const handleEnterDigit = (digit: number) => {
    noteFirstInteraction(startedAtRef);
    updateBoard(enterSudokuDigit(board, digit));
  };

  const handleClearCell = () => {
    noteFirstInteraction(startedAtRef);
    updateBoard(clearSudokuCell(board));
  };

  const handleUndo = () => {
    noteFirstInteraction(startedAtRef);
    updateBoard(undoSudokuMove(board));
  };

  const handleReset = () => {
    noteFirstInteraction(startedAtRef);
    updateBoard(resetSudokuBoard(board));
  };

  const handleSubmit = () => {
    if (!isSudokuBoardFilled(board)) {
      return;
    }

    if (!isSudokuBoardValidComplete(board)) {
      setValidationError(
        "تحتوي الشبكة على أرقام متكررة. راجع الخانات المُعلّمة ثم أعد الإرسال.",
      );
      return;
    }

    const elapsedMs =
      startedAtRef.current === null
        ? 0
        : Math.max(0, Date.now() - startedAtRef.current);

    if (!signedIn) {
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
          trackGameFinished({
            game: "sudoku",
            signedIn: true,
            result: "won",
            timeMs: elapsedMs,
            mode: String(board.size),
          });
          markPwaGameCompleted();
          const { newlyUnlockedSize } = applyOptimisticSudokuSolve(unlocks, board.size);
          onComplete({
            size: board.size,
            elapsedMs,
            summary,
            newlyUnlockedSize,
            challengeToken: null,
            solution: null,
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
  const canClearSelected =
    canEditSelected &&
    board.selectedIndex !== null &&
    (board.grid[board.selectedIndex] ?? 0) !== 0;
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
            canEditSelected={canEditSelected}
            canClearSelected={canClearSelected}
            canUndo={board.history.length > 0}
            canReset={
              board.history.length > 0 ||
              board.grid.some((value, index) => value !== board.givens[index])
            }
            canSubmit={isFilled && !isStaleChallenge}
            submitPending={submit.isPending}
            hasSubmitError={submitFailureCode !== null && !isStaleChallenge}
            onDigit={handleEnterDigit}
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

export function SudokuScreen() {
  const queryClient = useQueryClient();
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const [selectedSize, setSelectedSize] = useState<SudokuSize>(4);
  const [round, setRound] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedResult, setCompletedResult] = useState<CompletedSudokuResult | null>(
    null,
  );

  // Disable querying while showing the completion screen so removing spent
  // challenge tokens never triggers a discarded background /next fetch.
  const query = useSudokuNext(selectedSize, round, {
    enabled: completedResult === null,
  });
  const startedChallengeRef = useRef<string | null>(null);
  const loadedChallengeToken = query.data?.puzzle.challenge_token ?? null;
  const loadedPuzzleSize = query.data?.puzzle.size ?? null;

  useEffect(() => {
    if (
      completedResult !== null ||
      loadedChallengeToken === null ||
      loadedPuzzleSize === null
    ) {
      return;
    }
    if (startedChallengeRef.current === loadedChallengeToken) {
      return;
    }
    startedChallengeRef.current = loadedChallengeToken;
    trackGameStarted({
      game: "sudoku",
      signedIn,
      mode: String(loadedPuzzleSize),
    });
  }, [completedResult, loadedChallengeToken, loadedPuzzleSize, signedIn]);

  useEffect(() => {
    if (completedResult !== null) {
      clearSudokuSessionCache(queryClient);
    }
  }, [completedResult, queryClient]);

  useEffect(() => {
    if (round > 0) {
      queryClient.removeQueries({
        queryKey: [SUDOKU_NEXT_QUERY_KEY],
        type: "inactive",
      });
    }
  }, [round, queryClient]);

  const handleSelectSize = (nextSize: SudokuSize) => {
    if (nextSize === selectedSize && completedResult === null) {
      return;
    }
    setIsSubmitting(false);
    setCompletedResult(null);
    setSelectedSize(nextSize);
  };

  const handlePlayNext = (nextSize: SudokuSize) => {
    setIsSubmitting(false);
    setCompletedResult(null);
    setSelectedSize(nextSize);
    setRound((current) => current + 1);
  };

  if (completedResult !== null) {
    return (
      <SudokuResultState
        size={completedResult.size}
        elapsedMs={completedResult.elapsedMs}
        signedIn={signedIn}
        summary={completedResult.summary}
        newlyUnlockedSize={completedResult.newlyUnlockedSize}
        challengeToken={completedResult.challengeToken}
        solution={completedResult.solution}
        achievementCatalog={me.data?.achievements}
        onPlayNext={handlePlayNext}
      />
    );
  }

  if (query.isPending) {
    return (
      <SudokuSurface wide aria-busy="true" aria-label="سودوكو">
        <SudokuHeader
          size={selectedSize}
          showNewPuzzle
          newPuzzleDisabled
          newPuzzlePending={round > 0}
        />
        <SudokuLoadingBody size={selectedSize} />
      </SudokuSurface>
    );
  }

  if (query.isError) {
    const fetchError =
      query.error instanceof SudokuFetchError
        ? query.error
        : new SudokuFetchError("INTERNAL_ERROR", "");

    if (fetchError.code === "PUZZLE_UNAVAILABLE") {
      return (
        <SudokuSurface aria-label="سودوكو">
          <SudokuHeader size={selectedSize} />
          <Empty className="flex-1 border">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="size-12">
                <Grid3X3Icon aria-hidden="true" className="size-6" />
              </EmptyMedia>
              <EmptyTitle className="text-base font-semibold">
                لا توجد ألغاز سودوكو متاحة حاليًا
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
        </SudokuSurface>
      );
    }

    return (
      <SudokuSurface aria-label="سودوكو">
        <SudokuHeader size={selectedSize} />
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>
            {getSudokuFetchMessage(fetchError.code, fetchError.remainingToNext)}
          </AlertTitle>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {fetchError.code === "ADAPTIVE_LOCKED" && selectedSize !== 4 && (
            <Button
              size="lg"
              className="h-11 min-w-32"
              onClick={() => handleSelectSize(4)}
            >
              العودة إلى <bdi className="tabular-nums">4×4</bdi>
            </Button>
          )}
          <Button
            variant={fetchError.code === "ADAPTIVE_LOCKED" ? "outline" : "default"}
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
      </SudokuSurface>
    );
  }

  const data = query.data;
  const unlocks = data?.unlocks ?? DEFAULT_GUEST_UNLOCKS;

  return (
    <SudokuSurface wide aria-label="سودوكو">
      <SudokuHeader
        size={data.puzzle.size}
        onNewPuzzle={() => handlePlayNext(data.puzzle.size)}
        newPuzzleDisabled={query.isFetching || isSubmitting}
      />
      <SudokuPlayableBoard
        key={`${data.puzzle.challenge_token}-${selectedSize}-${round}`}
        puzzle={data.puzzle}
        unlocks={unlocks}
        signedIn={signedIn}
        onSelectSize={handleSelectSize}
        onNewPuzzle={() => handlePlayNext(data.puzzle.size)}
        onSubmittingChange={setIsSubmitting}
        onComplete={setCompletedResult}
      />
    </SudokuSurface>
  );
}
