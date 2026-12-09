"use client";

import type { ComponentProps, CSSProperties } from "react";
import type { MatrixGridSize } from "@/lib/game/matrix";
import { useRovingGridNavigation } from "@/lib/hooks/use-roving-grid-navigation";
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
  const { setItemRef, getItemTabIndex, handleItemFocus, handleItemKeyDown } =
    useRovingGridNavigation({
      itemCount: props.gridSize * props.gridSize,
      columns: props.gridSize,
    });

  if (props.mode === "reveal") {
    const { gridSize, litIndices, className, ...rest } = props;
    const lit = new Set(litIndices);

    return (
      <div
        className={cn(
          "grid aspect-square w-full",
          gridSize === 6 ? "gap-1 min-[360px]:gap-2" : "gap-2",
          className,
        )}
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

  return (
    <div
      className={cn(
        "grid aspect-square w-full",
        gridSize === 6 ? "gap-1 min-[360px]:gap-2" : "gap-2",
        className,
      )}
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
            ref={setItemRef(index)}
            type="button"
            tabIndex={getItemTabIndex(index)}
            aria-pressed={isSelected}
            aria-label={`بلاطة، الصف ${row}، العمود ${column}`}
            autoFocus={index === 0}
            onClick={() => onTileToggle(index)}
            onFocus={() => handleItemFocus(index)}
            onKeyDown={(event) => handleItemKeyDown(event, index)}
            className={cn(
              "aspect-square h-full w-full min-h-0 min-w-0 touch-manipulation rounded-lg border p-0 outline-none select-none motion-safe:transition-[background-color,border-color,opacity] motion-safe:ease-out focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-90",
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
