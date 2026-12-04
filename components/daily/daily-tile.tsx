import { cn } from "cn";

interface DailyTileProps {
  readonly word: string;
  readonly selected: boolean;
  readonly onToggle: () => void;
}

/**
 * One word tile of the daily board. Selection is announced through
 * aria-pressed and painted only with the indigo action accent — the difficulty
 * colors stay exclusive to revealed groups and the legend, so a selected tile
 * can never hint at its group.
 */
export function DailyTile({ word, selected, onToggle }: DailyTileProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={cn(
        "flex min-h-16 w-full touch-manipulation items-center justify-center rounded-lg border px-1.5 text-center text-xs font-medium leading-relaxed break-words outline-none select-none transition-[background-color,border-color,opacity] ease-out focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-90 sm:min-h-19 sm:px-2 sm:text-sm",
        selected
          ? "border-primary bg-primary/10"
          : "border-border/70 bg-card [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50",
      )}
    >
      <span className="block">{word}</span>
    </button>
  );
}
