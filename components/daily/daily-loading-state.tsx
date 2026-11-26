import { Skeleton } from "@/components/ui/skeleton";
import { DailySurface } from "./daily-surface";

const TILE_COUNT = 16;
const LEGEND_CHIP_COUNT = 4;

/** Mirrors the playable layout so the swap causes no structural jump. */
export function DailyLoadingState() {
  return (
    <DailySurface aria-busy="true" aria-label="لغز اليوم">
      <div className="flex items-baseline justify-between gap-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-5 w-14 rounded-4xl" />
      </div>
      <Skeleton className="h-5 w-60" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: LEGEND_CHIP_COUNT }, (_, index) => (
          <Skeleton key={index} className="h-9 w-20 rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: TILE_COUNT }, (_, index) => (
          <Skeleton key={index} className="min-h-19 rounded-lg" />
        ))}
      </div>
      <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
    </DailySurface>
  );
}
