"use client";

import { useState } from "react";

import { trackGameStarted } from "@/lib/analytics/track-analytics-event";
import type { LogicCatalogItem } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import { useGuestStartToken } from "@/lib/hooks/use-guest-start-token";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { LogicFetchError } from "@/lib/logic/fetch-logic-next";
import { useLogicNext } from "@/lib/logic/use-logic-next";
import { LogicErrorState, LogicHeader, LogicLoadingBody } from "./logic-header";
import { LogicPlayableBoard, type CompletedLogicResult } from "./logic-playable-board";
import { LogicResultState } from "./logic-result-state";
import { LogicSurface } from "./logic-surface";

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
  const loadedLogicId = query.data?.puzzle.id ?? null;
  const loadedLogicSize = query.data?.puzzle.size ?? null;
  const activeLoadedKey =
    loadedLogicId !== null
      ? `${loadedLogicId}:${round}`
      : completedResult !== null
        ? `${completedResult.puzzleId}:${round}`
        : null;

  const activeGuestStartToken = useGuestStartToken({
    activeKey: activeLoadedKey,
    signedIn,
    paused: completedResult !== null || loadedLogicId === null,
    buildRequest: () =>
      loadedLogicId !== null
        ? { game: "logic_grid", logic_puzzle_id: loadedLogicId }
        : null,
    onTrackStart: () => {
      if (loadedLogicSize !== null) {
        trackGameStarted({
          game: "logic_grid",
          signedIn,
          mode: String(loadedLogicSize),
        });
      }
    },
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
        puzzleId={completedResult.puzzleId}
        title={completedResult.title}
        size={completedResult.size}
        elapsedMs={completedResult.elapsedMs}
        signedIn={signedIn}
        summary={completedResult.summary}
        guestStartToken={activeGuestStartToken}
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

    return (
      <LogicErrorState
        fetchError={fetchError}
        hideHeading={hideHeading}
        selectedPuzzleId={selectedPuzzleId}
        isFetching={query.isFetching}
        onRetry={() => void query.refetch()}
        onPickRandom={handlePickRandom}
      />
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
