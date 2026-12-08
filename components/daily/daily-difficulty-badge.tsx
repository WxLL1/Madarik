import { cn } from "cn";

import { DIFFICULTY_STYLES } from "@/components/difficulty-legend";
import { Badge } from "@/components/ui/badge";
import {
  DAILY_STAGE_DIFFICULTY_LABELS,
  type DailyStageDifficulty,
} from "@/lib/game/daily-bundle";
import type { Difficulty } from "@/lib/game/schemas";

const DAILY_DIFFICULTY_MAP: Readonly<
  Record<
    DailyStageDifficulty,
    {
      readonly rampLevel: Difficulty;
      readonly className: string;
    }
  >
> = {
  easy: {
    rampLevel: 1,
    className: "border-d1/50 bg-d1-soft text-foreground",
  },
  medium: {
    rampLevel: 2,
    className: "border-d2/50 bg-d2-soft text-foreground",
  },
  hard: {
    rampLevel: 3,
    className: "border-d3/50 bg-d3-soft text-foreground",
  },
};

export function DailyDifficultyIcon({
  difficulty,
  className,
}: {
  readonly difficulty: DailyStageDifficulty;
  readonly className?: string;
}) {
  const Icon = DIFFICULTY_STYLES[DAILY_DIFFICULTY_MAP[difficulty].rampLevel].icon;
  return <Icon className={className} aria-hidden="true" />;
}

/** Non-color-only difficulty badge aligned with the --d1..--d4 sunset ramp. */
export function DailyDifficultyBadge({
  difficulty,
  className,
}: {
  readonly difficulty: DailyStageDifficulty;
  readonly className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(DAILY_DIFFICULTY_MAP[difficulty].className, className)}
    >
      <DailyDifficultyIcon difficulty={difficulty} />
      {DAILY_STAGE_DIFFICULTY_LABELS[difficulty]}
    </Badge>
  );
}
