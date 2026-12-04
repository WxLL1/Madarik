"use client";

import { useRef, type ComponentProps, type CSSProperties, type KeyboardEvent } from "react";
import type { MatrixGridSize } from "@/lib/game/matrix";
import { cn } from "cn";

type MatrixGridBaseProps = Omit<ComponentProps<"div">, "children">;

type MatrixRevealGridProps = MatrixGridBaseProps & {
  /** The pattern is on display: tiles are presentational, nothing to tap. */
  readonly mode: "reveal";
  readonly gridSize: MatrixGridSize;
  /** Zero-based lit tile indices, straight from the game engine. */
  readonly litIndices: readonly number[];
};

type MatrixInputGridProps = MatrixGridBaseProps & {
  /** The pattern is hidden: every tile is a selectable button. */
  readonly mode: "input";
  readonly gridSize: MatrixGridSize;
  readonly selection: readonly number[];
  readonly onTileToggle: (index: number) => void;
};

type MatrixGridProps = MatrixRevealGridProps | MatrixInputGridProps;

/**
 * Track sizing is dynamic — a static Tailwind class cannot express
 * repeat(gridSize) — so the columns are set inline with minmax(0, 1fr) and the
 * square aspect comes from the container.
 */
function gridStyle(gridSize: MatrixGridSize): CSSProperties {
  return {
    gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))`,
  };
}

/**
 * Presentational renderer for the matrix board (PRD §5.2). Purely index-based:
 * the grid flows RTL in the DOM while the engine's indices never change
 * meaning. The lit pattern is only ever painted in reveal mode; input mode
 * renders identical anonymous tiles so the board cannot leak the answer.
 */
export function MatrixGrid(props: MatrixGridProps) {
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);

  if (props.mode === "reveal") {
    const { gridSize, litIndices, className, ...rest } = props;
    const lit = new Set(litIndices);

    return (
      <div
        className={cn("grid aspect-square w-full gap-2", className)}
        style={gridStyle(gridSize)}
        {...rest}
      >
        {Array.from({ length: gridSize * gridSize }, (_, index) => (
          <div
            key={index}
            className={cn(
              "aspect-square h-full w-full min-h-0 min-w-0 rounded-lg border",
              lit.has(index)
                ? "border-primary/70 bg-primary"
                : "border-border/70 bg-card",
            )}
          />
        ))}
      </div>
    );
  }

  const { gridSize, selection, onTileToggle, className, ...rest } = props;
  const selected = new Set(selection);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const row = Math.floor(index / gridSize);
    const col = index % gridSize;
    const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
    let nextRow = row;
    let nextCol = col;

    if (event.key === "ArrowUp") {
      nextRow = Math.max(0, row - 1);
    } else if (event.key === "ArrowDown") {
      nextRow = Math.min(gridSize - 1, row + 1);
    } else if (event.key === "ArrowRight") {
      nextCol = isRtl ? Math.max(0, col - 1) : Math.min(gridSize - 1, col + 1);
    } else if (event.key === "ArrowLeft") {
      nextCol = isRtl ? Math.min(gridSize - 1, col + 1) : Math.max(0, col - 1);
    } else {
      return;
    }

    event.preventDefault();
    tileRefs.current[nextRow * gridSize + nextCol]?.focus();
  };

  return (
    <div
      className={cn("grid aspect-square w-full gap-2", className)}
      style={gridStyle(gridSize)}
      {...rest}
    >
      {Array.from({ length: gridSize * gridSize }, (_, index) => {
        const isSelected = selected.has(index);
        // Logical order: row 1 starts at the start side (the right edge in
        // RTL). Screen-reader navigation walks the DOM in exactly this order.
        const row = Math.floor(index / gridSize) + 1;
        const column = (index % gridSize) + 1;

        return (
          <button
            key={index}
            ref={(element) => {
              tileRefs.current[index] = element;
            }}
            type="button"
            aria-pressed={isSelected}
            aria-label={`بلاطة، الصف ${row}، العمود ${column}`}
            autoFocus={index === 0}
            onClick={() => onTileToggle(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "aspect-square h-full w-full min-h-0 min-w-0 touch-manipulation rounded-lg border p-0 outline-none select-none transition-[background-color,border-color,opacity] ease-out focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-90",
              isSelected
                ? "border-primary bg-primary/10"
                : "border-border/70 bg-card [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50",
            )}
          />
        );
      })}
    </div>
  );
}
