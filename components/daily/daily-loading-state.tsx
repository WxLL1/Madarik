import { Skeleton } from "@/components/ui/skeleton";

const STAGE_COUNT = 6;

/**
 * Shared 6-stage loading skeleton for both DailyPrefetchFallback and client-side
 * pending states in DailyScreen.
 */
export function DailyLoadingState() {
  return (
    <>
      <Skeleton className="h-19.5 w-full rounded-lg lg:hidden" aria-hidden="true" />
      <div className="hidden lg:grid lg:grid-cols-6 lg:gap-2" aria-hidden="true">
        {Array.from({ length: STAGE_COUNT }, (_, index) => (
          <Skeleton key={index} className="h-15 rounded-lg" />
        ))}
      </div>
      <div
        className="flex flex-col gap-4 rounded-xl border bg-card/60 p-3.5 sm:p-6"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-6 w-20 rounded-4xl" />
        </div>
        <div className="flex min-h-104 flex-col justify-center gap-4">
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
        <div className="flex justify-center border-t pt-3">
          <Skeleton className="h-11 w-32 rounded-lg" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل لغز اليوم…</p>
    </>
  );
}
