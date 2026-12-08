"use client";

import { DifficultyLegend } from "@/components/difficulty-legend";
import { WordConnectionsBoard } from "@/components/word-connections/word-connections-board";
import type {
  DailyStageOutcome,
  DailyWordConnectionsStage as DailyWordConnectionsStageData,
} from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";

export function DailyWordConnectionsStage({
  puzzleDate,
  stage,
  continueLabel,
  onStageComplete,
  onProgressChange,
}: {
  readonly puzzleDate: CivilDate;
  readonly stage: DailyWordConnectionsStageData;
  readonly continueLabel: string;
  readonly onStageComplete: (outcome: DailyStageOutcome) => void;
  readonly onProgressChange?: (info: {
    readonly mistakes: number;
    readonly resolved: boolean;
  }) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          صنّف الكلمات إلى أربع مجموعات مترابطة (الحدّ المسموح به{" "}
          <bdi className="tabular-nums">{stage.maxMistakes}</bdi> أخطاء).
        </p>
        <DifficultyLegend />
      </div>
      <WordConnectionsBoard
        puzzle={stage.puzzle}
        puzzleDate={puzzleDate}
        maxMistakes={stage.maxMistakes}
        continueLabel={continueLabel}
        onProgressChange={onProgressChange}
        onContinue={(attempt, timeMs) =>
          onStageComplete({
            stageIndex: stage.stageIndex,
            game: "word_connections",
            difficulty: stage.difficulty,
            passed: attempt.status === "won",
            mistakes: attempt.mistakes,
            timeMs,
          })
        }
      />
    </div>
  );
}
