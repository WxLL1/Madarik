"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { FlameIcon, LayersIcon, SproutIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_DIFFICULTY_LABELS,
  DAILY_STAGE_GAME_LABELS,
  type DailyStage,
  type DailyStageDifficulty,
  type DailyStageOutcome,
} from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";

interface StageRunnerProps {
  readonly puzzleDate: CivilDate;
  readonly stage: DailyStage;
  readonly nextGame?: DailyStage["game"] | null;
  readonly isLastStage: boolean;
  readonly finishPending?: boolean;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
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
    <div className="flex min-h-64 flex-col gap-3 sm:min-h-112" aria-busy="true">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-56 w-full rounded-xl sm:h-96" />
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

function DifficultyHeaderIcon({
  difficulty,
}: {
  readonly difficulty: DailyStageDifficulty;
}) {
  switch (difficulty) {
    case "easy":
      return <SproutIcon className="size-3.5" aria-hidden="true" />;
    case "medium":
      return <LayersIcon className="size-3.5" aria-hidden="true" />;
    case "hard":
      return <FlameIcon className="size-3.5" aria-hidden="true" />;
  }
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
  onStageComplete,
}: StageRunnerProps) {
  const continueLabel = getContinueLabel(isLastStage);
  const gameTitle = DAILY_STAGE_GAME_LABELS[stage.game];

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
    <div className="flex flex-col gap-3 rounded-xl border bg-card/60 p-3.5 sm:gap-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">
            المرحلة <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi> من{" "}
            <bdi className="tabular-nums">{DAILY_STAGE_COUNT}</bdi>
          </span>
          <h2 className="text-xl font-bold leading-snug text-foreground">
            {stage.game === "n_back" ? <bdi>{gameTitle}</bdi> : gameTitle}
          </h2>
        </div>
        <DailyDifficultyBadge difficulty={stage.difficulty} />
      </div>

      <div className="sr-only">
        <DifficultyHeaderIcon difficulty={stage.difficulty} />
        {DAILY_STAGE_DIFFICULTY_LABELS[stage.difficulty]}
      </div>

      {stage.game === "word_connections" ? (
        <DailyWordConnectionsStage
          puzzleDate={puzzleDate}
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "matrix" ? (
        <DailyMatrixStage
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "sudoku" ? (
        <DailySudokuStageView
          stage={stage}
          continueLabel={continueLabel}
          finishPending={finishPending}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "logic_grid" ? (
        <DailyLogicStageView
          stage={stage}
          continueLabel={continueLabel}
          finishPending={finishPending}
          onStageComplete={onStageComplete}
        />
      ) : stage.game === "n_back" ? (
        <DailyNBackStageView
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      ) : (
        <DailyReverseRecallStageView
          stage={stage}
          continueLabel={continueLabel}
          onStageComplete={onStageComplete}
        />
      )}
    </div>
  );
}
