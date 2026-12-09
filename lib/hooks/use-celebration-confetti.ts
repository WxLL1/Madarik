"use client";

import { useEffect, useRef } from "react";

import { fireMadarikConfetti } from "@/lib/game/confetti";

/**
 * Fires celebratory reduced-motion-aware confetti once when `active` becomes
 * true (e.g., standalone win or newly unlocked personal best).
 */
export function useCelebrationConfetti(active: boolean): void {
  const firedRef = useRef(false);

  useEffect(() => {
    if (!active) {
      firedRef.current = false;
      return;
    }
    if (firedRef.current) {
      return;
    }

    let cancelled = false;
    firedRef.current = true;
    void fireMadarikConfetti({ isCancelled: () => cancelled }).catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [active]);
}
