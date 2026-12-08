import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { SudokuSurface } from "@/components/sudoku/sudoku-surface";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchSudokuNextForUser,
  getCachedRequestMeSummary,
} from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { createQueryClient } from "@/lib/query-client";
import { ME_QUERY_KEY, SUDOKU_NEXT_QUERY_KEY } from "@/lib/query-keys";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function SudokuPrefetchFallback() {
  return (
    <SudokuSurface wide aria-busy="true" aria-label="سودوكو">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-2xl font-bold leading-snug">سودوكو</p>
            <Badge variant="secondary" className="tabular-nums">
              <bdi>4×4</bdi>
            </Badge>
          </div>
          <Skeleton className="h-11 w-28 shrink-0 rounded-lg" aria-hidden="true" />
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.
        </p>
      </div>
      <div
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8"
        aria-hidden="true"
      >
        <Skeleton className="aspect-square w-full rounded-lg" />
        <div className="flex flex-col gap-4 lg:min-h-113">
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
          </div>
          <Skeleton className="h-5 w-52" />
          <div className="grid grid-cols-4 gap-2">
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
          </div>
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل لغز سودوكو…</p>
    </SudokuSurface>
  );
}

export async function SudokuPrefetch({ children }: { readonly children: ReactNode }) {
  await connection();
  const queryClient = createQueryClient();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  const userId = session?.user.id ?? null;

  if (userId !== null) {
    const today = getRiyadhToday(new Date());
    const [meResult, nextResult] = await Promise.allSettled([
      getCachedRequestMeSummary(userId, today),
      fetchSudokuNextForUser({
        userId,
        requestedSize: 4,
        getClient: createSupabaseServiceRoleClient,
      }),
    ]);

    if (meResult.status === "fulfilled" && meResult.value !== null) {
      queryClient.setQueryData([ME_QUERY_KEY, userId], meResult.value);
    }
    if (nextResult.status === "fulfilled" && nextResult.value.ok) {
      queryClient.setQueryData(
        [SUDOKU_NEXT_QUERY_KEY, userId, 4, 0],
        nextResult.value.data,
      );
    }
  } else {
    try {
      const nextResult = await fetchSudokuNextForUser({
        userId: null,
        requestedSize: 4,
      });
      if (nextResult.ok) {
        queryClient.setQueryData([SUDOKU_NEXT_QUERY_KEY, null, 4, 0], nextResult.data);
      }
    } catch {
      // Client query surfaces retry UI cleanly on transient failure.
    }
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </ServerSessionProvider>
  );
}
