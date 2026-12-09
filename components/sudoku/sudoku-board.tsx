"use client";

import type { CSSProperties, KeyboardEvent } from "react";
import { cn } from "cn";

import {
  boxDimensions,
  colOf,
  isCellEditable,
  rowOf,
  type SudokuSize,
} from "@/lib/game/sudoku-core";
import {
  moveSudokuSelection,
  supportsSudokuNotes,
  type SudokuBoardState,
  type SudokuDirection,
} from "@/lib/game/sudoku-board";
import { useRovingGridNavigation } from "@/lib/hooks/use-roving-grid-navigation";

interface SudokuBoardProps {
  readonly board: SudokuBoardState;
  readonly onSelectCell: (index: number) => void;
  readonly onMoveSelection: (nextState: SudokuBoardState) => void;
  readonly onEnterDigit: (digit: number) => void;
  readonly onClearCell: () => void;
  readonly onToggleNotesMode?: () => void;
}

function gridStyle(size: SudokuSize): CSSProperties {
  return {
    gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
  };
}

function cellTextScale(size: SudokuSize): string {
  if (size === 4) {
    return "text-xl sm:text-2xl";
  }
  if (size === 6) {
    return "text-lg sm:text-xl";
  }
  return "text-sm min-[360px]:text-base sm:text-lg";
}

function cellAriaLabel(options: {
  readonly row: number;
  readonly col: number;
  readonly value: number;
  readonly notes: readonly number[];
  readonly editable: boolean;
  readonly conflicting: boolean;
}): string {
  const position = `الصف ${options.row + 1}، العمود ${options.col + 1}`;
  const kind = !options.editable
    ? `ثابتة: ${options.value}`
    : options.value === 0
      ? options.notes.length > 0
        ? `فارغة، ملاحظات: ${options.notes.join("، ")}`
        : "فارغة"
      : `مُدخلة: ${options.value}`;
  return options.conflicting ? `${position}، ${kind}، تعارض` : `${position}، ${kind}`;
}

/**
 * Interactive Sudoku grid (PRD §5.12). Purely index-based with RTL logical
 * box borders (`border-e` / `border-b`), weight/surface distinction between
 * fixed givens and editable cells, live conflict shapes, pencil-mark notes on
 * 6×6 & 9×9, and instant roving keyboard navigation without input animation.
 */
export function SudokuBoard({
  board,
  onSelectCell,
  onMoveSelection,
  onEnterDigit,
  onClearCell,
  onToggleNotesMode,
}: SudokuBoardProps) {
  const { setItemRef, itemRefs } = useRovingGridNavigation({
    itemCount: board.grid.length,
    columns: board.size,
    controlledIndex: board.selectedIndex,
    onSelectIndex: onSelectCell,
  });
  const { boxRows, boxCols } = boxDimensions(board.size);
  const conflictSet = new Set(board.conflicts);
  const selectedValue =
    board.selectedIndex !== null ? (board.grid[board.selectedIndex] ?? 0) : 0;
  const allowNotes = supportsSudokuNotes(board.size);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
    let direction: SudokuDirection | null = null;

    if (event.key === "ArrowUp") {
      direction = "up";
    } else if (event.key === "ArrowDown") {
      direction = "down";
    } else if (event.key === "ArrowRight") {
      direction = isRtl ? "start" : "end";
    } else if (event.key === "ArrowLeft") {
      direction = isRtl ? "end" : "start";
    }

    if (direction !== null) {
      event.preventDefault();
      const next = moveSudokuSelection(board, direction);
      onMoveSelection(next);
      if (next.selectedIndex !== null) {
        itemRefs.current[next.selectedIndex]?.focus();
      }
      return;
    }

    if (/^[1-9]$/.test(event.key)) {
      const digit = Number(event.key);
      if (digit <= board.size) {
        event.preventDefault();
        onEnterDigit(digit);
      }
      return;
    }

    if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
      event.preventDefault();
      onClearCell();
      return;
    }

    if (
      allowNotes &&
      onToggleNotesMode !== undefined &&
      (event.key === "n" || event.key === "N")
    ) {
      event.preventDefault();
      onToggleNotesMode();
    }
  };

  const candidates = allowNotes
    ? Array.from({ length: board.size }, (_, idx) => idx + 1)
    : [];

  return (
    <div
      role="group"
      aria-label={`شبكة سودوكو ${board.size}×${board.size}`}
      onKeyDown={handleKeyDown}
      className={cn(
        "mx-0 grid aspect-square overflow-hidden rounded-lg border-2 border-foreground/45 bg-card",
        board.size === 9
          ? "w-full max-[359px]:-mx-2 max-[359px]:w-[calc(100%+1rem)]"
          : "w-full",
      )}
      style={gridStyle(board.size)}
    >
      {board.grid.map((value, index) => {
        const row = rowOf(index, board.size);
        const col = colOf(index, board.size);
        const editable = isCellEditable(board.givens, index);
        const isSelected = board.selectedIndex === index;
        const isConflicting = conflictSet.has(index);
        const cellNotes = board.notes[index] ?? [];
        const matchesSelectedValue =
          !isSelected && selectedValue > 0 && value === selectedValue;

        const isLastCol = col === board.size - 1;
        const isLastRow = row === board.size - 1;
        const isBoxEndEdge = !isLastCol && (col + 1) % boxCols === 0;
        const isBoxBottomEdge = !isLastRow && (row + 1) % boxRows === 0;

        return (
          <button
            key={index}
            ref={setItemRef(index)}
            type="button"
            tabIndex={
              isSelected || (board.selectedIndex === null && index === 0) ? 0 : -1
            }
            data-readonly={!editable || undefined}
            data-conflict={isConflicting || undefined}
            aria-pressed={isSelected}
            aria-label={cellAriaLabel({
              row,
              col,
              value,
              notes: cellNotes,
              editable,
              conflicting: isConflicting,
            })}
            onClick={() => onSelectCell(index)}
            className={cn(
              "relative flex h-full w-full min-h-0 min-w-0 touch-manipulation items-center justify-center p-0 leading-none select-none outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              !isLastCol &&
                (isBoxEndEdge
                  ? "border-e-2 border-e-foreground/45"
                  : "border-e border-e-border"),
              !isLastRow &&
                (isBoxBottomEdge
                  ? "border-b-2 border-b-foreground/45"
                  : "border-b border-b-border"),
              cellTextScale(board.size),
              editable
                ? "bg-card font-medium text-primary [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/40"
                : "bg-muted/75 font-bold text-foreground",
              isConflicting &&
                "z-10 bg-destructive/15 text-destructive ring-2 ring-inset ring-destructive/80",
              isSelected &&
                (isConflicting
                  ? "z-20 ring-2 ring-inset ring-primary"
                  : "z-20 bg-primary/12 ring-2 ring-inset ring-primary"),
            )}
          >
            {isConflicting && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute rounded-full bg-destructive",
                  board.size === 9
                    ? "top-0.5 start-0.5 size-1 sm:top-1 sm:start-1 sm:size-1.5"
                    : "top-1 start-1 size-1.5",
                )}
              />
            )}
            {value > 0 ? (
              <bdi
                className={cn(
                  "tabular-nums",
                  matchesSelectedValue &&
                    !isConflicting &&
                    "underline decoration-primary/60 decoration-2 underline-offset-4",
                )}
              >
                {value}
              </bdi>
            ) : allowNotes && cellNotes.length > 0 ? (
              <span
                aria-hidden="true"
                className={cn(
                  "grid h-full w-full grid-cols-3 place-items-center p-0.5 leading-none tabular-nums",
                  board.size === 6
                    ? "grid-rows-2 text-[10px] sm:text-xs"
                    : "grid-rows-3 text-[9px] min-[360px]:text-[10px] sm:text-xs",
                )}
              >
                {candidates.map((digit) => {
                  const hasNote = cellNotes.includes(digit);
                  const matchesDigit = hasNote && selectedValue === digit;
                  return (
                    <span
                      key={digit}
                      className={cn(
                        hasNote
                          ? matchesDigit
                            ? "font-bold text-primary"
                            : "font-medium text-muted-foreground"
                          : "opacity-0",
                      )}
                    >
                      {hasNote ? digit : ""}
                    </span>
                  );
                })}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
