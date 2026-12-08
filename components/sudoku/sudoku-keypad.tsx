"use client";

import { EraserIcon, RotateCcwIcon, Undo2Icon } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { SudokuSize } from "@/lib/game/sudoku-core";

interface SudokuKeypadProps {
  readonly size: SudokuSize;
  readonly canEditSelected: boolean;
  readonly canClearSelected: boolean;
  readonly canUndo: boolean;
  readonly canReset: boolean;
  readonly canSubmit: boolean;
  readonly submitPending: boolean;
  readonly hasSubmitError: boolean;
  readonly onDigit: (digit: number) => void;
  readonly onClear: () => void;
  readonly onUndo: () => void;
  readonly onReset: () => void;
  readonly onSubmit: () => void;
}

/**
 * Touch-friendly keypad and action controls (≥ 44px targets at every width).
 */
export function SudokuKeypad({
  size,
  canEditSelected,
  canClearSelected,
  canUndo,
  canReset,
  canSubmit,
  submitPending,
  hasSubmitError,
  onDigit,
  onClear,
  onUndo,
  onReset,
  onSubmit,
}: SudokuKeypadProps) {
  const digits = Array.from({ length: size }, (_, index) => index + 1);

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label="لوحة الأرقام"
        className={cn(
          "grid gap-2",
          size === 4 ? "grid-cols-4" : size === 6 ? "grid-cols-6" : "grid-cols-5",
        )}
      >
        {digits.map((digit) => (
          <Button
            key={digit}
            type="button"
            variant="outline"
            size="lg"
            disabled={!canEditSelected || submitPending}
            onClick={() => onDigit(digit)}
            aria-label={`إدخال الرقم ${digit}`}
            className="h-11 text-base font-semibold"
          >
            <bdi className="tabular-nums">{digit}</bdi>
          </Button>
        ))}
        {size === 9 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!canClearSelected || submitPending}
            onClick={onClear}
            aria-label="مسح الخانة المحددة"
            className="h-11"
          >
            <EraserIcon aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {size !== 9 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!canClearSelected || submitPending}
            onClick={onClear}
            className="h-11 min-w-fit flex-1"
          >
            <EraserIcon data-icon="inline-start" aria-hidden="true" />
            مسح
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={!canUndo || submitPending}
          onClick={onUndo}
          className="h-11 min-w-fit flex-1"
        >
          <Undo2Icon
            data-icon="inline-start"
            className="rtl:-scale-x-100"
            aria-hidden="true"
          />
          تراجع
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={!canReset || submitPending}
          onClick={onReset}
          className="h-11 min-w-fit flex-1"
        >
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          إعادة الضبط
        </Button>
      </div>

      <Button
        type="button"
        size="lg"
        disabled={!canSubmit || submitPending}
        onClick={onSubmit}
        className="h-11 w-full"
      >
        {submitPending && <Spinner aria-hidden="true" data-icon="inline-start" />}
        {hasSubmitError ? "أعد إرسال الحل" : "إرسال الحل"}
      </Button>
    </div>
  );
}
