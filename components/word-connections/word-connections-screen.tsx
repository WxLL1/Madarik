"use client";

import { useState } from "react";
import { RefreshCwIcon } from "lucide-react";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { DifficultyLegend } from "@/components/difficulty-legend";
import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { Button } from "@/components/ui/button";
import {
  trackGameFinished,
  trackGameStarted,
} from "@/lib/analytics/track-analytics-event";
import { GamePostError, type GamePostErrorCode } from "@/lib/api/game-post";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import type { DailyGameState } from "@/lib/game/daily-connections";
import type { Puzzle } from "@/lib/game/schemas";
import { useGuestPreparedClaim } from "@/lib/hooks/use-guest-claim-flow";
import { useGuestStartToken } from "@/lib/hooks/use-guest-start-token";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { computeGuestPotentialReward } from "@/lib/progression/guest-potential";
import { markPwaGameCompleted } from "@/lib/pwa/install-state";
import { WordConnectionsFetchError } from "@/lib/word-connections/fetch-word-connections-next";
import { useWordConnectionsFinish } from "@/lib/word-connections/use-word-connections-finish";
import { useWordConnectionsNext } from "@/lib/word-connections/use-word-connections-next";
import { WordConnectionsBoard } from "./word-connections-board";
import {
  WordConnectionsResultView,
  type CompletedWordConnectionsRun,
} from "./word-connections-result-view";
import {
  WordConnectionsErrorState,
  WordConnectionsLoadingState,
  WordConnectionsSurface,
} from "./word-connections-surface";

export function WordConnectionsScreen() {
  const { user } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const riyadhToday = useRiyadhToday();

  const [round, setRound] = useState(0);
  const [excludeId, setExcludeId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedWordConnectionsRun | null>(null);
  const [boardHasProgress, setBoardHasProgress] = useState(false);
  const [confirmNewPuzzleId, setConfirmNewPuzzleId] = useState<string | null>(null);

  const query = useWordConnectionsNext(round, excludeId, {
    enabled: completed === null,
  });
  const finish = useWordConnectionsFinish();
  const loadedPuzzleId = query.data?.puzzle.id ?? null;
  const activeStartKey =
    loadedPuzzleId !== null
      ? `${round}:${loadedPuzzleId}:${signedIn ? "auth" : "guest"}`
      : null;

  const fetchedGuestToken = useGuestStartToken({
    activeKey: activeStartKey,
    signedIn,
    paused: completed !== null || loadedPuzzleId === null,
    buildRequest: () =>
      loadedPuzzleId !== null
        ? { game: "word_connections", puzzle_id: loadedPuzzleId }
        : null,
    onTrackStart: () => {
      trackGameStarted({ game: "word_connections", signedIn });
    },
  });

  const activeGuestStartToken =
    completed !== null ? completed.guestStartToken : fetchedGuestToken;

  const claimKey =
    completed !== null
      ? `wc:${round}:${completed.puzzleId}:${completed.elapsedMs}`
      : "idle";
  const { canClaim, handleSignInClick } = useGuestPreparedClaim({
    enabled: completed !== null && !signedIn && activeGuestStartToken !== null,
    game: "word_connections",
    claimKey,
    signInHref: "/signin?next=/word-connections",
    buildSubmission: () =>
      completed === null || activeGuestStartToken === null
        ? null
        : {
            game: "word_connections",
            guest_start_token: activeGuestStartToken,
            puzzle_id: completed.puzzleId,
            outcome: completed.outcome,
            mistakes: completed.mistakes,
            elapsed_ms: completed.elapsedMs,
            guesses: completed.guesses.map((row) => [...row]),
          },
  });

  const handleLoadNewPuzzle = (currentId: string | null) => {
    finish.reset();
    setBoardHasProgress(false);
    setConfirmNewPuzzleId(null);
    setCompleted(null);
    setExcludeId(currentId);
    setRound((value) => value + 1);
  };

  const requestNewPuzzle = (currentId: string) => {
    if (boardHasProgress) {
      setConfirmNewPuzzleId(currentId);
      return;
    }
    handleLoadNewPuzzle(currentId);
  };

  const handleComplete = (
    puzzleId: string,
    puzzle: Puzzle,
    sessionToken: string | null,
    guestStartToken: string | null,
  ) => {
    return (attempt: DailyGameState, elapsedMs: number) => {
      const outcome = attempt.status === "won" ? "win" : "loss";

      trackGameFinished({
        game: "word_connections",
        signedIn,
        result: outcome === "win" ? "won" : "lost",
        mistakes: attempt.mistakes,
        timeMs: elapsedMs,
      });
      markPwaGameCompleted();

      setCompleted({
        puzzleId,
        puzzle,
        sessionToken,
        guestStartToken,
        outcome,
        mistakes: attempt.mistakes,
        guesses: attempt.guesses,
        elapsedMs,
        summary: null,
      });

      if (!signedIn || sessionToken === null) {
        return;
      }

      finish.mutate(
        {
          puzzle_id: puzzleId,
          outcome,
          mistakes: attempt.mistakes,
          elapsed_ms: elapsedMs,
          guesses: attempt.guesses.map((row) => [...row]),
          session_token: sessionToken,
        },
        {
          onSuccess: (summary) => {
            setCompleted((current) =>
              current && current.puzzleId === puzzleId
                ? { ...current, summary }
                : current,
            );
          },
        },
      );
    };
  };

  if (completed !== null) {
    const finishFailureCode: GamePostErrorCode | null =
      finish.isError && finish.error instanceof GamePostError
        ? finish.error.code
        : null;
    const potential = !signedIn
      ? computeGuestPotentialReward(
          {
            game: "word_connections",
            outcome: completed.outcome,
            mistakes: completed.mistakes,
          },
          riyadhToday,
        )
      : null;

    return (
      <WordConnectionsResultView
        completed={completed}
        round={round}
        signedIn={signedIn}
        finishPending={finish.isPending}
        finishFailureCode={finishFailureCode}
        canClaim={canClaim}
        potential={potential}
        achievementCatalog={me.data?.achievements}
        onSignInClick={handleSignInClick}
        onRetryFinish={() => {
          if (completed.sessionToken === null) {
            return;
          }
          finish.mutate(
            {
              puzzle_id: completed.puzzleId,
              outcome: completed.outcome,
              mistakes: completed.mistakes,
              elapsed_ms: completed.elapsedMs,
              guesses: completed.guesses.map((row) => [...row]),
              session_token: completed.sessionToken,
            },
            {
              onSuccess: (nextSummary) => {
                setCompleted((current) =>
                  current ? { ...current, summary: nextSummary } : current,
                );
              },
            },
          );
        }}
        onLoadNewPuzzle={handleLoadNewPuzzle}
      />
    );
  }

  if (query.isPending) {
    return <WordConnectionsLoadingState />;
  }

  if (query.isError) {
    const fetchError =
      query.error instanceof WordConnectionsFetchError
        ? query.error
        : new WordConnectionsFetchError("INTERNAL_ERROR", "");

    return (
      <WordConnectionsErrorState
        fetchError={fetchError}
        isFetching={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;

  return (
    <WordConnectionsSurface wide aria-label="الربط اللغوي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
          {signedIn && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              حللت <bdi className="tabular-nums">{data.solvedCount}</bdi> من{" "}
              <bdi className="tabular-nums">{data.totalCount}</bdi> لغزًا
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HowToPlayDialog game="word_connections" />
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 shrink-0 px-3"
            disabled={query.isFetching}
            onClick={() => requestNewPuzzle(data.puzzle.id)}
          >
            <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
            لغز جديد
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
          </p>
          <DifficultyLegend />

          {data.repeat && (
            <p
              role="status"
              className="rounded-lg border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground"
            >
              أكملتَ جميع الألغاز المتاحة؛ يُعرض لك لغز إضافي للتمرين.
            </p>
          )}
        </div>

        <WordConnectionsBoard
          key={`${data.puzzle.id}-${round}`}
          puzzle={data.puzzle.payload}
          onProgressChange={({ hasProgress }) =>
            setBoardHasProgress(Boolean(hasProgress))
          }
          onComplete={handleComplete(
            data.puzzle.id,
            data.puzzle.payload,
            data.session_token ?? null,
            activeGuestStartToken,
          )}
        />
      </div>

      <ConfirmActionDialog
        open={confirmNewPuzzleId !== null}
        title="بدء لغز جديد؟"
        description="ستفقد تقدمك الحالي في هذا اللغز عند الانتقال إلى لغز جديد."
        confirmLabel="لغز جديد"
        confirmVariant="destructive"
        onOpenChange={(open) => {
          if (!open) {
            setConfirmNewPuzzleId(null);
          }
        }}
        onConfirm={() => {
          if (confirmNewPuzzleId !== null) {
            handleLoadNewPuzzle(confirmNewPuzzleId);
          }
        }}
      />
    </WordConnectionsSurface>
  );
}
