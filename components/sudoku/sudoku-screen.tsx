"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { trackGameStarted } from "@/lib/analytics/track-analytics-event";
import type { SudokuUnlocksSummary } from "@/lib/api/sudoku";
import type { SudokuSize } from "@/lib/game/sudoku-core";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { clearSudokuSessionCache } from "@/lib/sudoku/clear-sudoku-session-cache";
import { SudokuFetchError } from "@/lib/sudoku/fetch-sudoku-next";
import { SUDOKU_NEXT_QUERY_KEY, useSudokuNext } from "@/lib/sudoku/use-sudoku-next";
import { SudokuErrorState, SudokuHeader, SudokuLoadingBody } from "./sudoku-header";
import {
  SudokuPlayableBoard,
  type CompletedSudokuResult,
} from "./sudoku-playable-board";
import { SudokuResultState } from "./sudoku-result-state";
import { SudokuSurface } from "./sudoku-surface";

const DEFAULT_GUEST_UNLOCKS: SudokuUnlocksSummary = {
  unlocked: { "4": true, "6": false, "9": false },
  solves: { "4": 0, "6": 0, "9": 0 },
  remainingToNext: 3,
};

export function SudokuScreen() {
  const queryClient = useQueryClient();
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const [selectedSize, setSelectedSize] = useState<SudokuSize>(4);
  const [round, setRound] = useState(0);
  const [hasProgress, setHasProgress] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | { readonly kind: "size"; readonly size: SudokuSize }
    | { readonly kind: "new"; readonly size: SudokuSize }
    | null
  >(null);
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
    setHasProgress(false);
    setCompletedResult(null);
    setSelectedSize(nextSize);
  };

  const handlePlayNext = (nextSize: SudokuSize) => {
    setIsSubmitting(false);
    setHasProgress(false);
    setCompletedResult(null);
    setSelectedSize(nextSize);
    setRound((current) => current + 1);
  };

  const requestSelectSize = (nextSize: SudokuSize) => {
    if (nextSize === selectedSize && completedResult === null) {
      return;
    }
    if (completedResult === null && hasProgress) {
      setPendingAction({ kind: "size", size: nextSize });
      return;
    }
    handleSelectSize(nextSize);
  };

  const requestNewPuzzle = (nextSize: SudokuSize) => {
    if (completedResult === null && hasProgress) {
      setPendingAction({ kind: "new", size: nextSize });
      return;
    }
    handlePlayNext(nextSize);
  };

  const handleConfirmPendingAction = () => {
    const action = pendingAction;
    setPendingAction(null);
    if (action === null) {
      return;
    }
    if (action.kind === "size") {
      handleSelectSize(action.size);
    } else {
      handlePlayNext(action.size);
    }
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

    return (
      <SudokuErrorState
        fetchError={fetchError}
        selectedSize={selectedSize}
        isFetching={query.isFetching}
        onSelectSize4={() => handleSelectSize(4)}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  const unlocks = data?.unlocks ?? DEFAULT_GUEST_UNLOCKS;

  return (
    <SudokuSurface wide aria-label="سودوكو">
      <SudokuHeader
        size={data.puzzle.size}
        onNewPuzzle={() => requestNewPuzzle(data.puzzle.size)}
        newPuzzleDisabled={query.isFetching || isSubmitting}
      />
      <SudokuPlayableBoard
        key={`${data.puzzle.challenge_token}-${selectedSize}-${round}`}
        puzzle={data.puzzle}
        unlocks={unlocks}
        signedIn={signedIn}
        onSelectSize={requestSelectSize}
        onNewPuzzle={() => handlePlayNext(data.puzzle.size)}
        onProgressChange={setHasProgress}
        onSubmittingChange={setIsSubmitting}
        onComplete={(result) => {
          setHasProgress(false);
          setCompletedResult(result);
        }}
      />
      <ConfirmActionDialog
        open={pendingAction !== null}
        title="بدء لغز جديد؟"
        description="سيُفقد تقدّمك الحالي في شبكة سودوكو هذه."
        confirmLabel="نعم، لغز جديد"
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
          }
        }}
        onConfirm={handleConfirmPendingAction}
      />
    </SudokuSurface>
  );
}
