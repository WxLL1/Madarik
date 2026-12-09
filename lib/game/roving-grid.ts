/** Logical 2D grid navigation directions independent of RTL/LTR layout. */
export type RovingGridDirection = "up" | "down" | "start" | "end";

export type GridKeyCommand = RovingGridDirection | "home" | "end-of-grid";

/**
 * Translates a keyboard navigation key into a logical grid movement command,
 * flipping horizontal arrows when the host container renders in RTL.
 */
export function resolveGridKeyCommand(
  key: string,
  isRtl: boolean,
): GridKeyCommand | null {
  switch (key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowRight":
      return isRtl ? "start" : "end";
    case "ArrowLeft":
      return isRtl ? "end" : "start";
    case "Home":
      return "home";
    case "End":
      return "end-of-grid";
    default:
      return null;
  }
}

/**
 * Computes the next valid zero-based item index inside a row-major grid of
 * `columns` width and `itemCount` total items, clamping at boundaries and
 * supporting partially filled final rows.
 */
export function stepRovingGridIndex(options: {
  readonly currentIndex: number;
  readonly itemCount: number;
  readonly columns: number;
  readonly command: GridKeyCommand;
}): number {
  const { currentIndex, itemCount, columns, command } = options;
  if (itemCount <= 0 || columns <= 0) {
    return 0;
  }

  const clampedCurrent = Math.max(0, Math.min(itemCount - 1, currentIndex));
  const col = clampedCurrent % columns;

  switch (command) {
    case "home":
      return 0;
    case "end-of-grid":
      return itemCount - 1;
    case "up": {
      const candidate = clampedCurrent - columns;
      return candidate >= 0 ? candidate : clampedCurrent;
    }
    case "down": {
      const candidate = clampedCurrent + columns;
      return candidate < itemCount ? candidate : clampedCurrent;
    }
    case "start":
      return col > 0 ? clampedCurrent - 1 : clampedCurrent;
    case "end":
      return col < columns - 1 && clampedCurrent + 1 < itemCount
        ? clampedCurrent + 1
        : clampedCurrent;
  }
}
