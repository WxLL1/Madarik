import { Skeleton } from "@/components/ui/skeleton";

const TILE_COUNT = 16;

/**
 * The loading body: board-shaped skeletons. The static header (title,
 * subtitle, difficulty legend) lives in the screen's shared shell so it paints
 * real text from the prerendered HTML and persists across the swap (see
 * DailyHeader in daily-screen).
 */
export function DailyLoadingState() {
  return (
    <>
      <div className="grid grid-cols-4 gap-2" aria-hidden="true">
        {Array.from({ length: TILE_COUNT }, (_, index) => (
          <Skeleton key={index} className="min-h-19 rounded-lg" />
        ))}
      </div>
      <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
    </>
  );
}
