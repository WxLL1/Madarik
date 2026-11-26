"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useMadarikHydration, useMadarikStore } from "@/lib/store/madarik-store";

import { StreakSummary } from "./streak-summary";

/**
 * The home page's streak element. Persisted counts are shown only after the
 * store has hydrated, so the prerendered HTML and the first client render
 * agree; a skeleton line holds the card's shape until then.
 */
export function StreakCard() {
  const hydrationReady = useMadarikHydration();
  const streak = useMadarikStore((state) => state.streak);

  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      {hydrationReady ? (
        <StreakSummary streak={streak} />
      ) : (
        <Skeleton className="h-5 w-52" />
      )}
    </div>
  );
}
