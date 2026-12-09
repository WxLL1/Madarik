"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { SkipForwardIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAME_LABELS,
  type DailyStage,
  type DailyStageOutcome,
} from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { useFocusOnTransition } from "@/lib/hooks/use-focus-on-transition";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";

interface StageRunnerProps {
  readonly puzzleDate: CivilDate;
  readonly stage: DailyStage;
  readonly nextGame?: DailyStage["game"] | null;
  readonly isLastStage: boolean;
  readonly finishPending?: boolean;
  readonly focusHeadingOnMount?: boolean;
  readonly onStageComplete: (
    outcome: DailyStageOutcome,
    meta?: { readonly skipped?: boolean },
  ) => void;
}

const STAGE_PRELOADERS: Readonly<Record<DailyStage["game"], () => Promise<unknown>>> = {
  word_connections: () => import("./stages/word-connections-stage"),
  matrix: () => import("./stages/matrix-stage"),
  sudoku: () => import("./stages/sudoku-stage"),
  logic_grid: () => import("./stages/logic-stage"),
  n_back: () => import("./stages/nback-stage"),
  reverse_recall: () => import("./stages/reverse-recall-stage"),
};

function StageLoadingSkeleton() {
  return (
    <div className="flex min-h-104 flex-col gap-3" aria-busy="true">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-88 w-full rounded-xl" />
      <p className="sr-only">جارٍ تجهيز المرحلة…</p>
    </div>
  );
}

const DailyWordConnectionsStage = dynamic(
  () =>
    import("./stages/word-connections-stage").then(
      (mod) => mod.DailyWordConnectionsStage,
    ),
  { loading: StageLoadingSkeleton },
);

const DailyMatrixStage = dynamic(
  () => import("./stages/matrix-stage").then((mod) => mod.DailyMatrixStage),
  { loading: StageLoadingSkeleton },
);

const DailySudokuStageView = dynamic(
  () => import("./stages/sudoku-stage").then((mod) => mod.DailySudokuStageView),
  { loading: StageLoadingSkeleton },
);

const DailyLogicStageView = dynamic(
  () => import("./stages/logic-stage").then((mod) => mod.DailyLogicStageView),
  { loading: StageLoadingSkeleton },
);

const DailyNBackStageView = dynamic(
  () => import("./stages/nback-stage").then((mod) => mod.DailyNBackStageView),
  { loading: StageLoadingSkeleton },
);

const DailyReverseRecallStageView = dynamic(
  () =>
    import("./stages/reverse-recall-stage").then(
      (mod) => mod.DailyReverseRecallStageView,
    ),
  { loading: StageLoadingSkeleton },
);

function getContinueLabel(isLastStage: boolean): string {
  return isLastStage ? "إنهاء وعرض النتيجة" : "متابعة إلى المرحلة التالية";
}

/**
 * Interactive dispatcher for one active stage (1–6) of the daily gauntlet.
 * Each game stage is loaded dynamically on demand to keep initial /daily JS minimal.
 */
export function DailyStageRunner({
  puzzleDate,
  stage,
  nextGame = null,
  isLastStage,
  finishPending = false,
  focusHeadingOnMount = false,
  onStageComplete,
}: StageRunnerProps) {
  const continueLabel = getContinueLabel(isLastStage);
  const gameTitle = DAILY_STAGE_GAME_LABELS[stage.game];
  const [stageResolved, setStageResolved] = useState(false);
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);
  const stageHeadingRef = useFocusOnTransition(focusHeadingOnMount, stage.stageIndex);
  const progressRef = useRef<{ mistakes: number; resolved: boolean }>({
    mistakes: 0,
    resolved: false,
  });
  const mountedAtRef = useRef<number | null>(null);

  useEffect(() => {
    mountedAtRef.current = Date.now();
  }, []);

  const handleProgressChange = useCallback(
    (progress: { readonly mistakes: number; readonly resolved: boolean }) => {
      progressRef.current = progress;
      setStageResolved((current) =>
        current === progress.resolved ? current : progress.resolved,
      );
      if (progress.resolved) {
        setSkipDialogOpen(false);
      }
    },
    [],
  );

  const handleConfirmSkip = () => {
    setSkipDialogOpen(false);
    const elapsed =
      mountedAtRef.current !== null
        ? Math.max(0, Date.now() - mountedAtRef.current)
        : 0;
    onStageComplete(
      {
        stageIndex: stage.stageIndex,
        game: stage.game,
        difficulty: stage.difficulty,
        passed: false,
        mistakes: progressRef.current.mistakes,
        timeMs: elapsed,
      },
      { skipped: true },
    );
  };

  useEffect(() => {
    if (nextGame === null) {
      return;
    }
    const preload = () => {
      void STAGE_PRELOADERS[nextGame]?.().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(preload, { timeout: 2000 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = window.setTimeout(preload, 500);
    return () => window.clearTimeout(timer);
  }, [nextGame]);

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card/60 p-3.5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">
            المرحلة <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>
          </span>
          <h2
            ref={stageHeadingRef}
            tabIndex={-1}
            className="text-xl font-bold leading-snug text-foreground outline-none"
          >
            {stage.game === "n_back" ? <bdi>{gameTitle}</bdi> : gameTitle}
          </h2>
        </div>
        <DailyDifficultyBadge difficulty={stage.difficulty} />
      </div>

      <div className="flex min-h-104 flex-col">
        {stage.game === "word_connections" ? (
          <DailyWordConnectionsStage
            puzzleDate={puzzleDate}
            stage={stage}
            continueLabel={continueLabel}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        ) : stage.game === "matrix" ? (
          <DailyMatrixStage
            stage={stage}
            continueLabel={continueLabel}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        ) : stage.game === "sudoku" ? (
          <DailySudokuStageView
            stage={stage}
            finishPending={finishPending}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        ) : stage.game === "logic_grid" ? (
          <DailyLogicStageView
            stage={stage}
            finishPending={finishPending}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        ) : stage.game === "n_back" ? (
          <DailyNBackStageView
            stage={stage}
            continueLabel={continueLabel}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        ) : (
          <DailyReverseRecallStageView
            stage={stage}
            continueLabel={continueLabel}
            onStageComplete={onStageComplete}
            onProgressChange={handleProgressChange}
          />
        )}
      </div>

      {!stageResolved ? (
        <div className="flex justify-center border-t pt-3">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={finishPending}
            className="min-h-11 px-4 text-sm text-muted-foreground"
            onClick={() => setSkipDialogOpen(true)}
          >
            <SkipForwardIcon
              data-icon="inline-start"
              className="rtl:-scale-x-100"
              aria-hidden="true"
            />
            تخطّي المرحلة
          </Button>
        </div>
      ) : null}

      <Dialog open={skipDialogOpen} onOpenChange={setSkipDialogOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>هل تريد تخطّي هذه المرحلة؟</DialogTitle>
            <DialogDescription>
              سيُحتسَب التخطّي مرحلةً غير مكتملة، وتنتقل بعدها إلى المرحلة التالية دون خسارة
              باقي جولة اليوم.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              size="lg"
              className="h-11"
              onClick={handleConfirmSkip}
            >
              نعم، تخطّي المرحلة
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11"
              onClick={() => setSkipDialogOpen(false)}
            >
              متابعة اللعب
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
