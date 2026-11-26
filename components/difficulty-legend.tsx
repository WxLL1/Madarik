import { cn } from "cn";
import {
  MoonIcon,
  SproutIcon,
  SunIcon,
  WavesIcon,
  type LucideIcon,
} from "lucide-react";

import type { Difficulty } from "@/lib/game/schemas";

/**
 * The daily game's difficulty vocabulary (PRD §5.1): four levels, each a color
 * plus a shape icon — color is never the only difference. Shared by the legend,
 * the solved-group bands, and the result reveal.
 */
export const DIFFICULTY_STYLES: Readonly<
  Record<Difficulty, { name: string; icon: LucideIcon; chip: string }>
> = {
  1: { name: "سهل", icon: SunIcon, chip: "bg-d1 text-d1-foreground" },
  2: { name: "متوسط", icon: SproutIcon, chip: "bg-d2 text-d2-foreground" },
  3: { name: "صعب", icon: WavesIcon, chip: "bg-d3 text-d3-foreground" },
  4: { name: "خبير", icon: MoonIcon, chip: "bg-d4 text-d4-foreground" },
};

export function DifficultyLegend() {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="list"
      aria-label="مستويات التحدّي"
    >
      {([1, 2, 3, 4] as const).map((difficulty) => {
        const { name, icon: Icon, chip } = DIFFICULTY_STYLES[difficulty];
        return (
          <span
            key={difficulty}
            role="listitem"
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium leading-relaxed",
              chip,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {name}
          </span>
        );
      })}
    </div>
  );
}
