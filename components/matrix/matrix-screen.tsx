"use client";

import { useEffect, useState } from "react";
import { HeartIcon } from "lucide-react";
import { cn } from "cn";
import {
  createMatrixGame,
  MATRIX_GRID_THRESHOLDS,
  MATRIX_REVEAL_DURATION_MS,
  MATRIX_STARTING_LIVES,
  submitCappedMatrixSelection,
  type MatrixGameState,
} from "@/lib/game/matrix";
import { trackMatrixPlayed } from "@/lib/analytics/track-analytics-event";
import { GamePostError } from "@/lib/api/game-post";
import { getMatrixProgress } from "@/lib/api/me";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { useMatrixFinish } from "@/lib/hooks/use-matrix-finish";
import { MatrixGameOverState } from "./matrix-game-over-state";
import { MatrixGrid } from "./matrix-grid";
import { MatrixStartState } from "./matrix-start-state";
import { MatrixSurface } from "./matrix-surface";

type MatrixPhase = "reveal" | "input";
type MatrixOutcome = "correct" | "wrong";

/** 3–10 take the plural in Arabic; 11+ take the singular. */
function tileNoun(count: number): string {
  return count >= 3 && count <= 10 ? "بلاطات" : "بلاطة";
}

/**
 * /matrix screen (PRD §5.2). The engine (lib/game/matrix) owns all rules;
 * this shell runs the presentation loop: reveal the lit pattern for the
 * engine's fixed duration, hide it, auto-submit the selection the moment it
 * reaches the lit count, then reveal the next pattern. The recorded best
 * lives on the server (PRD §5.2): a signed-in game posts its finish through
 * the one progression write and reads the best back through /api/me, while a
 * guest sees the pinned sign-in prompt — nothing is saved for them.
 */
export function MatrixScreen() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const signedIn = user !== null;
  const me = useMe();
  const currentDisplayName = me.data?.profile.displayName ?? user?.name ?? null;
  const statsPending = sessionPending || (signedIn && me.data === undefined);
  const matrixProgress = signedIn ? getMatrixProgress(me.data) : undefined;
  const bestLevel = matrixProgress?.bestLevel ?? 0;
  const plays = matrixProgress?.plays ?? 0;

  const [game, setGame] = useState<MatrixGameState | null>(null);
  const [phase, setPhase] = useState<MatrixPhase>("reveal");
  const [selection, setSelection] = useState<readonly number[]>([]);
  const [outcome, setOutcome] = useState<MatrixOutcome>("correct");
  const [newBest, setNewBest] = useState(false);
  const finish = useMatrixFinish();

  const startGame = () => {
    finish.reset();
    setGame(createMatrixGame());
    setPhase("reveal");
    setSelection([]);
    setOutcome("correct");
    setNewBest(false);
  };

  /* 7.3 — the reveal window: the lit pattern shows for exactly the engine's
   * duration, then input begins. The timeout is cancelled when the pattern
   * changes (next reveal) and on unmount. A background tab may fire it late;
   * the reveal never ends early. */
  useEffect(() => {
    if (game === null || game.status !== "playing" || phase !== "reveal") {
      return;
    }
    const timer = window.setTimeout(() => setPhase("input"), MATRIX_REVEAL_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [game, phase]);

  /* 7.4 — tap toggles the selection; the moment it reaches the lit count, the
   * engine resolves it (founder decision: auto-submit at count). A correct
   * answer advances one level; a wrong one costs a life and repeats the level
   * with a fresh pattern. Both restart the reveal. */
  const handleTileToggle = (index: number) => {
    if (game === null || game.status !== "playing" || phase !== "input") {
      return;
    }

    const nextSelection = selection.includes(index)
      ? selection.filter((tile) => tile !== index)
      : [...selection, index];

    if (nextSelection.length < game.pattern.length) {
      setSelection(nextSelection);
      return;
    }

    const next = submitCappedMatrixSelection(
      game,
      nextSelection,
      MATRIX_GRID_THRESHOLDS,
    );

    /* 7.6 — a finished game is recorded exactly once: this runs on the one
     * tap that completes the game, never on re-render. A signed-in game posts
     * its finish (the server keeps the best; the me refetch refreshes every
     * surface), and the new-best moment compares against the not-yet-updated
     * server best so it stays honest. A guest posts nothing (nothing is
     * saved) and sees no best claim. */
    if (next.status === "game_over") {
      if (signedIn) {
        setNewBest(me.data !== undefined && next.level > bestLevel);
        finish.mutate({ best_level: next.level });
      } else {
        setNewBest(false);
      }
      /* The same once-per-game tap also reports the completed practice game,
       * scored by the highest level reached this session. */
      trackMatrixPlayed(next.level);
    }

    setGame(next);
    setSelection([]);
    setOutcome(next.lives < game.lives ? "wrong" : "correct");
    setPhase("reveal");
  };

  if (game === null) {
    return (
      <MatrixStartState
        bestLevel={bestLevel}
        plays={plays}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        statsPending={statsPending}
        onStart={startGame}
      />
    );
  }

  if (game.status === "game_over") {
    const finishFailure =
      finish.isError && finish.error instanceof GamePostError
        ? { code: finish.error.code }
        : undefined;

    return (
      <MatrixGameOverState
        level={game.level}
        bestLevel={signedIn ? bestLevel : null}
        isNewBest={newBest}
        signedIn={signedIn}
        currentDisplayName={currentDisplayName}
        finishPending={finish.isPending}
        finishSummary={finish.data ?? null}
        achievementCatalog={me.data?.achievements}
        finishFailure={finishFailure}
        onRetryFinish={
          finishFailure === undefined || finish.isPending
            ? undefined
            : () => finish.mutate({ best_level: game.level })
        }
        onReplay={startGame}
      />
    );
  }

  const currentBestLevel = bestLevel;

  return (
    <MatrixSurface aria-label="لوحة التدريب">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <p className="font-medium leading-relaxed">
            المستوى <bdi className="tabular-nums">{game.level}</bdi>
          </p>
          {currentBestLevel > 0 && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              الأفضل <bdi className="tabular-nums">{currentBestLevel}</bdi>
            </p>
          )}
        </div>
        <div>
          <span className="sr-only">
            الأرواح: <bdi>{game.lives}</bdi> من <bdi>{MATRIX_STARTING_LIVES}</bdi>
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: MATRIX_STARTING_LIVES }, (_, life) => (
              <HeartIcon
                key={life}
                className={cn(
                  "size-4",
                  life < game.lives
                    ? "fill-primary text-primary"
                    : "fill-muted text-border",
                )}
              />
            ))}
          </span>
        </div>
      </div>

      {phase === "reveal" && outcome === "wrong" && (
        <p
          role="status"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm leading-relaxed"
        >
          إجابة خاطئة: خسرتَ روحًا، ويعاد المستوى نفسه بنمط جديد.
        </p>
      )}
      {phase === "reveal" && outcome === "correct" && game.level > 1 && (
        <p
          role="status"
          className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm leading-relaxed"
        >
          إجابة صحيحة، أحسنت.
        </p>
      )}

      {phase === "reveal" ? (
        <MatrixGrid
          mode="reveal"
          gridSize={game.gridSize}
          litIndices={game.pattern}
          className="-mx-2 sm:mx-0"
          role="img"
          aria-label={`لوحة المستوى ${game.level}: ${game.pattern.length} ${tileNoun(game.pattern.length)} مضيئة من ${game.gridSize * game.gridSize}`}
        />
      ) : (
        <MatrixGrid
          mode="input"
          gridSize={game.gridSize}
          selection={selection}
          onTileToggle={handleTileToggle}
          className="-mx-2 sm:mx-0"
          role="group"
          aria-label="اختر البلاطات التي تتذكرها"
        />
      )}

      {phase === "input" && (
        <p
          className="text-center text-sm leading-relaxed text-muted-foreground"
          aria-live="polite"
        >
          اخترت <bdi className="tabular-nums">{selection.length}</bdi> من{" "}
          <bdi className="tabular-nums">{game.pattern.length}</bdi>{" "}
          {tileNoun(game.pattern.length)}.
        </p>
      )}
    </MatrixSurface>
  );
}
