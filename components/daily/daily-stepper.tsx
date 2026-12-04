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
  const activeStage =
    stages.find(
      (stage) =>
        stage.stageIndex === currentStageIndex &&
        !completedByIndex.has(stage.stageIndex),
    ) ?? stages[stages.length - 1];
  const activeLabel = activeStage ? DAILY_STAGE_GAME_LABELS[activeStage.game] : "";

  return (
    <nav aria-label="مراحل لغز اليوم الست" className="w-full">
      {activeStage && (
        <div className="flex flex-col gap-2 rounded-lg border bg-card px-3 py-2.5 lg:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              المرحلة <bdi className="tabular-nums">{activeStage.stageIndex + 1}</bdi>{" "}
              من <bdi className="tabular-nums">{stages.length}</bdi>:{" "}
              {activeStage.game === "n_back" ? <bdi>{activeLabel}</bdi> : activeLabel}
            </span>
            <DailyDifficultyBadge
              difficulty={activeStage.difficulty}
              className="text-[11px]"
            />
          </div>
          <ol className="grid grid-cols-6 gap-1.5">
            {stages.map((stage) => {
              const done = completedByIndex.get(stage.stageIndex);
              const isCurrent =
                stage.stageIndex === currentStageIndex && done === undefined;
              const label = DAILY_STAGE_GAME_LABELS[stage.game];

              return (
                <li
                  key={stage.stageIndex}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`المرحلة ${stage.stageIndex + 1}: ${label}`}
                  className={cn(
                    "flex h-7 items-center justify-center gap-1 rounded-md border text-[11px] font-medium",
                    isCurrent
                      ? "border-primary bg-primary/12 text-foreground"
                      : done !== undefined
                        ? "border-border bg-muted/50 text-foreground"
                        : "border-border/70 bg-muted/20 text-muted-foreground",
                  )}
                >
                  <bdi className="tabular-nums">{stage.stageIndex + 1}</bdi>
                  {done !== undefined ? (
                    done.passed ? (
                      <CheckCircle2Icon
                        className="size-3 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircleIcon
                        className="size-3 shrink-0 text-destructive"
                        aria-hidden="true"
                      />
                    )
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <ol className="hidden lg:grid lg:grid-cols-6 lg:gap-2">
        {stages.map((stage) => {
          const done = completedByIndex.get(stage.stageIndex);
          const isCurrent =
            stage.stageIndex === currentStageIndex && done === undefined;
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
