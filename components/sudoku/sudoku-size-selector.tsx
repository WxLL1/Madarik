"use client";

import { LockIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import type { SudokuUnlocksSummary } from "@/lib/api/sudoku";
import { SUDOKU_SIZES, type SudokuSize } from "@/lib/game/sudoku-core";
import { SUDOKU_UNLOCK_SOLVES } from "@/lib/progression/adaptive";
import { formatRemainingSolvesPhrase } from "@/lib/sudoku/fetch-sudoku-next";

interface SudokuSizeSelectorProps {
  readonly selectedSize: SudokuSize;
  readonly unlocks: SudokuUnlocksSummary;
  readonly signedIn: boolean;
  readonly disabled?: boolean;
  readonly onSelectSize: (size: SudokuSize) => void;
}

function sizeKey(size: SudokuSize): "4" | "6" | "9" {
  return String(size) as "4" | "6" | "9";
}

function lockedAriaDetail(
  size: SudokuSize,
  unlocks: SudokuUnlocksSummary,
  signedIn: boolean,
): string {
  if (!signedIn) {
    return "مقفل للضيوف، يتطلب تسجيل الدخول";
  }
  if (size === 6) {
    const remaining = Math.max(0, SUDOKU_UNLOCK_SOLVES - unlocks.solves["4"]);
    return `مقفل، يتبقّى ${formatRemainingSolvesPhrase(remaining)} من 4×4`;
  }
  if (!unlocks.unlocked["6"]) {
    return "مقفل، يُفتح بعد فتح 6×6 وإكمال 3 حلول منه";
  }
  const remaining = Math.max(0, SUDOKU_UNLOCK_SOLVES - unlocks.solves["6"]);
  return `مقفل، يتبقّى ${formatRemainingSolvesPhrase(remaining)} من 6×6`;
}

/**
 * Adaptive grid-size selector (PRD §5.12): 4×4 → 6×6 → 9×9. Locked sizes
 * carry a lock icon, disabled semantics, and explicit remaining-solve copy
 * so status never relies on color alone.
 */
export function SudokuSizeSelector({
  selectedSize,
  unlocks,
  signedIn,
  disabled = false,
  onSelectSize,
}: SudokuSizeSelectorProps) {
  const remainingFor6 = Math.max(0, SUDOKU_UNLOCK_SOLVES - unlocks.solves["4"]);
  const remainingFor9 = Math.max(0, SUDOKU_UNLOCK_SOLVES - unlocks.solves["6"]);

  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label="أحجام شبكة سودوكو"
        className="grid grid-cols-3 gap-2"
      >
        {SUDOKU_SIZES.map((size) => {
          const key = sizeKey(size);
          const isUnlocked = unlocks.unlocked[key];
          const isSelected = selectedSize === size;

          return (
            <Button
              key={size}
              type="button"
              variant={isSelected ? "default" : "outline"}
              size="lg"
              disabled={disabled || !isUnlocked}
              aria-pressed={isUnlocked ? isSelected : undefined}
              aria-label={
                isUnlocked
                  ? `شبكة ${size}×${size}`
                  : `شبكة ${size}×${size}، ${lockedAriaDetail(size, unlocks, signedIn)}`
              }
              onClick={() => onSelectSize(size)}
              className={cn(
                "h-11 justify-center",
                !isUnlocked && "bg-muted/50 text-muted-foreground",
              )}
            >
              {!isUnlocked && <LockIcon data-icon="inline-start" aria-hidden="true" />}
              <bdi className="tabular-nums">
                {size}×{size}
              </bdi>
            </Button>
          );
        })}
      </div>

      {!signedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/5 px-3 py-2 text-xs">
          <p className="leading-relaxed text-muted-foreground">
            الحجمان <bdi className="tabular-nums">6×6</bdi> و
            <bdi className="tabular-nums">9×9</bdi> مقفلان للضيوف.
          </p>
          <Button asChild variant="outline" size="lg" className="h-11">
            <Link
              href="/signin?next=/sudoku"
              prefetch={false}
              onClick={() => {
                void import("@/lib/analytics/track-analytics-event").then(
                  ({ trackAuthCtaClicked }) => {
                    trackAuthCtaClicked({
                      surface: "locked_tier_sudoku",
                      action: "signin",
                      game: "sudoku",
                    });
                  },
                );
              }}
            >
              تسجيل الدخول لفتحهما
            </Link>
          </Button>
        </div>
      ) : !unlocks.unlocked["6"] ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          لفتح <bdi className="tabular-nums">6×6</bdi>: يتبقّى{" "}
          <bdi className="tabular-nums">
            {formatRemainingSolvesPhrase(remainingFor6)}
          </bdi>{" "}
          من <bdi className="tabular-nums">4×4</bdi>.
        </p>
      ) : !unlocks.unlocked["9"] ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          لفتح <bdi className="tabular-nums">9×9</bdi>: يتبقّى{" "}
          <bdi className="tabular-nums">
            {formatRemainingSolvesPhrase(remainingFor9)}
          </bdi>{" "}
          من <bdi className="tabular-nums">6×6</bdi>.
        </p>
      ) : null}
    </div>
  );
}
