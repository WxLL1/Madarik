import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { LogicSurface } from "@/components/logic-grid/logic-surface";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCachedLogicNextForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { buildLogicNextQueryKey } from "@/lib/logic/use-logic-next";
import { createQueryClient } from "@/lib/query-client";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function LogicPrefetchFallback({
  hideHeading = false,
}: {
  readonly hideHeading?: boolean;
} = {}) {
  return (
    <LogicSurface wide aria-busy="true" aria-label="الألغاز المنطقية">
      {!hideHeading && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <p className="text-2xl font-bold leading-snug">الألغاز المنطقية</p>
            <Skeleton className="h-5 w-11 rounded-full" aria-hidden="true" />
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.
          </p>
        </div>
      )}
      <div
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
        aria-hidden="true"
      >
        <div className="grid grid-cols-3 gap-1.5 sm:min-w-52 sm:flex-1">
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-11 w-28 flex-1 rounded-lg sm:flex-initial" />
          <Skeleton className="h-11 w-24 flex-1 rounded-lg sm:flex-initial" />
        </div>
      </div>
      <div
        className="grid min-h-80 grid-cols-1 gap-5 lg:min-h-[42rem] lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start lg:gap-6"
        aria-hidden="true"
      >
        <Skeleton className="h-72 w-full rounded-xl" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل اللغز المنطقي…</p>
    </LogicSurface>
  );
}

export async function LogicPrefetch({
  children,
  initialPuzzleId = null,
}: {
  readonly children: ReactNode;
  readonly initialPuzzleId?: number | null;
}) {
  await connection();
  const queryClient = createQueryClient();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }
  const userId = session?.user.id ?? null;

  try {
    const result = await fetchCachedLogicNextForUser({
      client: createSupabaseServiceRoleClient(),
      userId,
      requestedSize: null,
      requestedId: initialPuzzleId,
    });
    if (result.ok) {
      queryClient.setQueryData(
        buildLogicNextQueryKey({
          userId,
          size: null,
          puzzleId: initialPuzzleId,
          round: 0,
        }),
        result.data,
      );
    }
  } catch {
    // Client query surfaces retry UI cleanly on transient failure.
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </ServerSessionProvider>
  );
}
