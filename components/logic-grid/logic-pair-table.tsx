"use client";

import { CheckCircle2Icon, CheckIcon, XIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { useRovingGridNavigation } from "@/lib/hooks/use-roving-grid-navigation";
import type { LogicCategory, LogicGridSize } from "@/lib/game/logic-grid-core";
import { logicCellKey, type LogicCellMark } from "@/lib/game/logic-grid-board";

interface LogicPairTableProps {
  readonly size: LogicGridSize;
  readonly catA: number;
  readonly catB: number;
  readonly categoryA: LogicCategory;
  readonly categoryB: LogicCategory;
  readonly grid: readonly (readonly LogicCellMark[])[];
  readonly conflictingCells: ReadonlySet<string>;
  readonly isPairSolved: boolean;
  readonly disabled?: boolean;
  readonly onToggleCell: (itemA: number, itemB: number) => void;
}

function markLabel(mark: LogicCellMark): string {
  switch (mark) {
    case "yes":
      return "نعم، مطابق";
    case "no":
      return "لا، مستبعد";
    default:
      return "غير محدّد";
  }
}

function cellAriaLabel(options: {
  readonly itemALabel: string;
  readonly itemBLabel: string;
  readonly mark: LogicCellMark;
  readonly conflicting: boolean;
}): string {
  const base = `${options.itemALabel} مع ${options.itemBLabel}: ${markLabel(options.mark)}`;
  return options.conflicting ? `${base}، تعارض` : base;
}

/**
 * Interactive N×N association sub-grid for one category pair (PRD §5.13).
 * Uses semantic row/column table headers, ≥ 44px button targets at 320px+,
 * distinct shape+tint states (unknown / ✓ / ✕), conflict corner markers, and
 * RTL-aware arrow-key movement.
 */
export function LogicPairTable({
  size,
  catA,
  catB,
  categoryA,
  categoryB,
  grid,
  conflictingCells,
  isPairSolved,
  disabled = false,
  onToggleCell,
}: LogicPairTableProps) {
  const isPrimaryPair = catA === 0;
  const { setItemRef, getItemTabIndex, handleItemFocus, handleItemKeyDown } =
    useRovingGridNavigation({
      itemCount: size * size,
      columns: size,
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-foreground">
          {categoryA.label} × {categoryB.label}
        </h3>
        <div className="flex items-center gap-1.5">
          {isPrimaryPair && <Badge variant="outline">أساسي</Badge>}
          {isPairSolved && (
            <Badge variant="secondary" className="gap-1">
              <CheckCircle2Icon aria-hidden="true" />
              مكتمل
            </Badge>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-lg border border-border bg-background">
        <table
          className={cn(
            "w-full table-fixed border-collapse bg-background",
            size === 4
              ? "min-w-[20rem] min-[390px]:min-w-0"
              : "min-w-[16rem] min-[360px]:min-w-0",
          )}
        >
          <caption className="sr-only">
            جدول الربط بين {categoryA.label} و{categoryB.label}
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cn(
                  "border-e border-b border-border bg-muted/40 p-1.5 text-center text-xs font-medium leading-snug text-muted-foreground",
                  size === 4 ? "w-16 sm:w-24" : "w-18 sm:w-28",
                )}
              >
                <span className="sr-only">
                  {categoryA.label} مقابل {categoryB.label}
                </span>
              </th>
              {categoryB.items.map((itemB, colIndex) => (
                <th
                  key={itemB}
                  scope="col"
                  className={cn(
                    "border-b border-border bg-muted/40 px-1.5 py-2 text-center text-xs font-medium leading-relaxed text-foreground wrap-break-word",
                    colIndex < size - 1 && "border-e border-e-border",
                  )}
                >
                  {itemB}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categoryA.items.map((itemA, rowIndex) => {
              const isLastRow = rowIndex === size - 1;
              return (
                <tr key={itemA}>
                  <th
                    scope="row"
                    className={cn(
                      "border-e border-border bg-muted/25 px-2 py-2 text-start text-xs font-medium leading-relaxed text-foreground wrap-break-word",
                      !isLastRow && "border-b border-b-border",
                    )}
                  >
                    {itemA}
                  </th>
                  {categoryB.items.map((itemB, colIndex) => {
                    const isLastCol = colIndex === size - 1;
                    const mark = grid[rowIndex]?.[colIndex] ?? "unknown";
                    const cellKey = logicCellKey(catA, rowIndex, catB, colIndex);
                    const isConflicting = conflictingCells.has(cellKey);

                    return (
                      <td
                        key={`${rowIndex}-${colIndex}`}
                        className={cn(
                          "p-0",
                          !isLastCol && "border-e border-e-border",
                          !isLastRow && "border-b border-b-border",
                        )}
                      >
                        <button
                          ref={setItemRef(rowIndex * size + colIndex)}
                          type="button"
                          tabIndex={getItemTabIndex(rowIndex * size + colIndex)}
                          disabled={disabled}
                          data-mark={mark}
                          data-conflict={isConflicting || undefined}
                          aria-label={cellAriaLabel({
                            itemALabel: itemA,
                            itemBLabel: itemB,
                            mark,
                            conflicting: isConflicting,
                          })}
                          onClick={() => onToggleCell(rowIndex, colIndex)}
                          onFocus={() => handleItemFocus(rowIndex * size + colIndex)}
                          onKeyDown={(event) =>
                            handleItemKeyDown(event, rowIndex * size + colIndex)
                          }
                          className={cn(
                            "relative flex min-h-11 w-full touch-manipulation items-center justify-center outline-none select-none motion-safe:transition-colors motion-safe:duration-150 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                            mark === "unknown" &&
                              "bg-card text-muted-foreground/45 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/40",
                            mark === "yes" &&
                              "bg-primary/15 font-semibold text-primary [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/20",
                            mark === "no" &&
                              "bg-muted/65 text-muted-foreground [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/80",
                            isConflicting &&
                              "z-10 bg-destructive/15 text-destructive ring-2 ring-inset ring-destructive/80",
                          )}
                        >
                          {isConflicting && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1 start-1 size-1.5 rounded-full bg-destructive"
                            />
                          )}
                          {mark === "yes" ? (
                            <CheckIcon className="size-5" aria-hidden="true" />
                          ) : mark === "no" ? (
                            <XIcon className="size-4" aria-hidden="true" />
                          ) : (
                            <span aria-hidden="true" className="text-xs">
                              ·
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
