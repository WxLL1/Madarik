"use client";

import { useEffect } from "react";
import { cn } from "cn";

import { MatrixGrid } from "@/components/matrix/matrix-grid";
import { MATRIX_REVEAL_DURATION_MS, type MatrixGridSize } from "@/lib/game/matrix";

export type MatrixPlayPhase = "breath" | "reveal" | "input";

export const MATRIX_WRONG_BREATH_MS = 700;

/**
 * Coordinates the 700ms wrong-attempt breath pause and 2-second reveal timer
 * for both standalone `/matrix` and the daily Matrix stage.
 */
export function useMatrixPhaseTimers({
  active,
  phase,
  attemptKey,
  onBreathComplete,
  onRevealComplete,
}: {
  readonly active: boolean;
  readonly phase: MatrixPlayPhase;
  readonly attemptKey: string | number;
  readonly onBreathComplete: () => void;
  readonly onRevealComplete: () => void;
}): void {
  useEffect(() => {
    if (!active || phase !== "breath") {
      return;
    }
    const timer = window.setTimeout(onBreathComplete, MATRIX_WRONG_BREATH_MS);
    return () => window.clearTimeout(timer);
  }, [active, phase, attemptKey, onBreathComplete]);

  useEffect(() => {
    if (!active || phase !== "reveal") {
      return;
    }
    const timer = window.setTimeout(onRevealComplete, MATRIX_REVEAL_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [active, phase, attemptKey, onRevealComplete]);
}

interface MatrixPhaseGridProps {
  readonly phase: MatrixPlayPhase;
  readonly gridSize: MatrixGridSize;
  readonly pattern: readonly number[];
  readonly selection: readonly number[];
  readonly onTileToggle: (index: number) => void;
  readonly className?: string;
  readonly breathAriaLabel: string;
  readonly revealAriaLabel?: string;
  readonly revealRole?: "img";
  readonly inputAriaLabel?: string;
  readonly inputRole?: "group";
}

/**
 * Shared breath / reveal / input Matrix board renderer used by standalone
 * `/matrix` and the daily Matrix stage.
 */
export function MatrixPhaseGrid({
  phase,
  gridSize,
  pattern,
  selection,
  onTileToggle,
  className,
  breathAriaLabel,
  revealAriaLabel,
  revealRole,
  inputAriaLabel,
  inputRole,
}: MatrixPhaseGridProps) {
  if (phase === "breath") {
    return (
      <MatrixGrid
        mode="reveal"
        gridSize={gridSize}
        litIndices={[]}
        className={cn(className, "opacity-60")}
        role={revealRole}
        aria-label={breathAriaLabel}
      />
    );
  }

  if (phase === "reveal") {
    return (
      <MatrixGrid
        mode="reveal"
        gridSize={gridSize}
        litIndices={pattern}
        className={className}
        role={revealRole}
        aria-label={revealAriaLabel}
      />
    );
  }

  return (
    <MatrixGrid
      mode="input"
      gridSize={gridSize}
      selection={selection}
      onTileToggle={onTileToggle}
      className={className}
      role={inputRole}
      aria-label={inputAriaLabel}
    />
  );
}
