import { FlameIcon, LayersIcon, SproutIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  DAILY_STAGE_DIFFICULTY_LABELS,
  type DailyStageDifficulty,
} from "@/lib/game/daily-bundle";
import { cn } from "cn";

const DIFFICULTY_STYLES: Readonly<
  Record<
    DailyStageDifficulty,
    {
      readonly className: string;
    }
  >
> = {
  easy: {
    className:
      "border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  },
  medium: {
    className:
      "border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  hard: {
    className:
      "border-rose-600/30 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  },
};

function DifficultyIcon({ difficulty }: { readonly difficulty: DailyStageDifficulty }) {
  switch (difficulty) {
    case "easy":
      return <SproutIcon aria-hidden="true" />;
    case "medium":
      return <LayersIcon aria-hidden="true" />;
    case "hard":
      return <FlameIcon aria-hidden="true" />;
  }
}

/** Non-color-only difficulty badge pairing shape icon + Arabic label. */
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
      className={cn(DIFFICULTY_STYLES[difficulty].className, className)}
    >
      <DifficultyIcon difficulty={difficulty} />
      {DAILY_STAGE_DIFFICULTY_LABELS[difficulty]}
    </Badge>
  );
}
