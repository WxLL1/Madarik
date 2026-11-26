import { cn } from "cn";

import { DIFFICULTY_STYLES } from "@/components/difficulty-legend";
import type { PuzzleGroup } from "@/lib/game/schemas";

interface DailyGroupBandProps {
  readonly group: PuzzleGroup;
}

/**
 * A solved group: the difficulty color and icon carry it, the label names it,
 * and the words state the solution plainly — the same band serves the board
 * during play and the full reveal on the result screen.
 */
export function DailyGroupBand({ group }: DailyGroupBandProps) {
  const { icon: Icon, chip } = DIFFICULTY_STYLES[group.difficulty];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg px-3 py-2",
        chip,
      )}
    >
      <span className="flex items-center gap-2 text-sm font-semibold leading-relaxed">
        <Icon className="size-4" aria-hidden="true" />
        {group.label}
      </span>
      <span className="text-sm font-medium leading-relaxed">
        {group.words.join("، ")}
      </span>
    </div>
  );
}
