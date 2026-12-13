"use client";

import { useCallback, useRef } from "react";

/**
 * Tracks elapsed milliseconds starting from the player's first meaningful
 * interaction on a board/stage (never from initial SSR mount).
 */
export function useElapsedTimer() {
  const startedAtRef = useRef<number | null>(null);

  const noteInteraction = useCallback(() => {
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }
  }, []);

  const measureElapsedMs = useCallback((): number => {
    return startedAtRef.current === null
      ? 0
      : Math.max(0, Date.now() - startedAtRef.current);
  }, []);

  const resetTimer = useCallback(() => {
    startedAtRef.current = null;
  }, []);

  return { noteInteraction, measureElapsedMs, resetTimer } as const;
}
