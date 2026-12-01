import { CheckCircle2Icon, XCircleIcon } from "lucide-react";

import {
  DAILY_STAGE_GAME_LABELS,
  type DailyStage,
  type DailyStageOutcome,
} from "@/lib/game/daily-bundle";
import { cn } from "cn";
import { DailyDifficultyBadge } from "./daily-difficulty-badge";

interface DailyStepperProps {
  readonly stages: readonly DailyStage[];
  readonly currentStageIndex: number;
  readonly completedStages: readonly DailyStageOutcome[];
}

/**
 * Six-stage progress bar showing stage number, Arabic game name, non-color-only
 * difficulty badge, and completion indicator for each step.
 */
export function DailyStepper({
  stages,
  currentStageIndex,
  completedStages,
}: DailyStepperProps) {
  const completedByIndex = new Map(
    completedStages.map((outcome) => [outcome.stageIndex, outcome]),
  );

  return (
    <nav aria-label="مراحل لغز اليوم الست" className="w-full">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((stage) => {
          const done = completedByIndex.get(stage.stageIndex);
          const isCurrent = stage.stageIndex === currentStageIndex && done === undefined;
          const label = DAILY_STAGE_GAME_LABELS[stage.game];

          return (
            <li
              key={stage.stageIndex}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "flex flex-col gap-1.5 rounded-lg border px-3 py-2 text-xs",
                isCurrent
                  ? "border-primary bg-primary/8"
                  : done !== undefined
                    ? "bg-muted/40 border-border"
                    : "bg-card border-border/70 text-muted-foreground",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-foreground">
                  <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi>.{" "}
                  {stage.game === "n_back" ? <bdi>{label}</bdi> : label}
                </span>
                {done !== undefined ? (
                  done.passed ? (
                    <CheckCircle2Icon
                      className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                      aria-label="ناجحة"
                    />
                  ) : (
                    <XCircleIcon
                      className="size-4 shrink-0 text-destructive"
                      aria-label="غير مكتملة"
                    />
                  )
                ) : null}
              </div>
              <DailyDifficultyBadge
                difficulty={stage.difficulty}
                className="self-start text-[11px]"
              />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
