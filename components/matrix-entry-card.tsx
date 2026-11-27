"use client";

import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { useMadarikHydration, useMadarikStore } from "@/lib/store/madarik-store";

/**
 * The home page's entry to the practice game (PRD §5.2): unlimited sessions,
 * with the locally stored best level shown once it exists. The whole card is
 * the link target, so the smallest pointer lands well inside the 44px floor,
 * and the stored counts stay hydration-gated like StreakCard.
 */
export function MatrixEntryCard() {
  const hydrationReady = useMadarikHydration();
  const matrix = useMadarikStore((state) => state.matrix);

  return (
    <Link
      href="/matrix"
      className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="flex items-center gap-2">
        <span className="text-xl font-semibold leading-snug">ذاكرة المصفوفة</span>
        <ChevronRightIcon
          className="ms-auto size-4 shrink-0 text-muted-foreground rtl:-scale-x-100"
          aria-hidden="true"
        />
      </div>
      <p className="leading-relaxed text-muted-foreground">
        تدريب غير محدود: راقب البلاطات المضيئة، ثم أعد إنتاجها من ذاكرتك.
      </p>
      {hydrationReady ? (
        matrix.plays > 0 && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            أفضل مستوى وصلتَ إليه: <bdi className="tabular-nums">{matrix.bestLevel}</bdi>
            .
          </p>
        )
      ) : (
        <Skeleton className="h-5 w-40" aria-hidden="true" />
      )}
    </Link>
  );
}
