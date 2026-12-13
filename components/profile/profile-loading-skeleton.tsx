"use client";

import { Skeleton } from "@/components/ui/skeleton";

export function ProfileLoadingSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-7 w-44 max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
            <Skeleton className="h-11 w-36 rounded-lg" />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-6 w-52 max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-44" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
          <Skeleton className="h-24 rounded-xl sm:col-span-2 lg:col-span-3" />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-36" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل بيانات الملف الشخصي…</p>
    </div>
  );
}
