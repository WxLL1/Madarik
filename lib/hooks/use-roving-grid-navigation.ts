"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";

import { resolveGridKeyCommand, stepRovingGridIndex } from "@/lib/game/roving-grid";

interface UseRovingGridNavigationOptions {
  readonly itemCount: number;
  readonly columns: number;
  readonly initialIndex?: number;
  readonly controlledIndex?: number | null;
  readonly onSelectIndex?: (nextIndex: number) => void;
}

/**
 * Shared RTL-aware roving-tabindex grid navigation hook for 2D boards
 * (`SudokuBoard`, `LogicPairTable`, `MatrixGrid`, `WordConnectionsBoard`):
 * collapses N×M button grids to a single Tab stop while supporting logical
 * Arrow keys, Home, and End.
 */
export function useRovingGridNavigation({
  itemCount,
  columns,
  initialIndex = 0,
  controlledIndex,
  onSelectIndex,
}: UseRovingGridNavigationOptions) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [uncontrolledIndex, setUncontrolledIndex] = useState(initialIndex);

  const rawIndex =
    controlledIndex !== undefined ? (controlledIndex ?? 0) : uncontrolledIndex;
  const activeIndex =
    itemCount <= 0 ? 0 : Math.max(0, Math.min(itemCount - 1, rawIndex));

  const setItemRef = useCallback(
    (index: number) => (element: HTMLButtonElement | null) => {
      itemRefs.current[index] = element;
    },
    [],
  );

  const focusIndex = useCallback(
    (index: number) => {
      if (itemCount <= 0) {
        return;
      }
      const next = Math.max(0, Math.min(itemCount - 1, index));
      if (controlledIndex === undefined) {
        setUncontrolledIndex(next);
      }
      onSelectIndex?.(next);
      itemRefs.current[next]?.focus();
    },
    [controlledIndex, itemCount, onSelectIndex],
  );

  const getItemTabIndex = useCallback(
    (index: number) => (index === activeIndex ? 0 : -1),
    [activeIndex],
  );

  const handleItemFocus = useCallback(
    (index: number) => {
      if (controlledIndex === undefined) {
        setUncontrolledIndex(index);
      }
      onSelectIndex?.(index);
    },
    [controlledIndex, onSelectIndex],
  );

  const handleItemKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, fromIndex: number = activeIndex): boolean => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }

      const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
      const command = resolveGridKeyCommand(event.key, isRtl);
      if (command === null) {
        return false;
      }

      event.preventDefault();
      const nextIndex = stepRovingGridIndex({
        currentIndex: fromIndex,
        itemCount,
        columns,
        command,
      });
      focusIndex(nextIndex);
      return true;
    },
    [activeIndex, columns, focusIndex, itemCount],
  );

  return {
    activeIndex,
    itemRefs,
    setItemRef,
    focusIndex,
    getItemTabIndex,
    handleItemFocus,
    handleItemKeyDown,
  };
}
