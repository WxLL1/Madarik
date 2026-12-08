import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { NBackSurface } from "@/components/n-back/nback-surface";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchNBackStateForUser,
  getCachedRequestMeSummary,
} from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { createQueryClient } from "@/lib/query-client";
import { ME_QUERY_KEY, NBACK_STATE_QUERY_KEY } from "@/lib/query-keys";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function NBackPrefetchFallback() {
  return (
    <NBackSurface wide aria-busy="true" aria-label="N-Back">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-2xl font-bold leading-snug sm:text-3xl">
            <bdi>N-Back</bdi>
          </p>
          <Badge variant="secondary" className="tabular-nums">
            <bdi>2-Back</bdi>
          </Badge>
        </div>
        <p className="leading-relaxed text-muted-foreground">
          تدريب ترفيهي قصير: راقب تسلسل الحروف العربية، وحدّد هل يطابق الحرف الحالي ما
          سبقه.
        </p>
      </div>
      <div
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:items-start lg:gap-10"
        aria-hidden="true"
      >
        <div className="flex flex-col gap-5">
          <Skeleton className="h-20 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-11 rounded-lg" />
            <Skeleton className="h-11 rounded-lg" />
          </div>
          <Skeleton className="h-26 w-full rounded-lg" />
          <Skeleton className="h-11 w-40 rounded-lg" />
        </div>
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل تحدّي الذاكرة العاملة…</p>
    </NBackSurface>
  );
}

export async function NBackPrefetch({ children }: { readonly children: ReactNode }) {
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
    const client = createSupabaseServiceRoleClient();
    const [meResult, stateResult] = await Promise.allSettled([
      getCachedRequestMeSummary(userId, today),
      fetchNBackStateForUser(client, userId),
    ]);

    if (meResult.status === "fulfilled" && meResult.value !== null) {
      queryClient.setQueryData([ME_QUERY_KEY, userId], meResult.value);
    }
    if (stateResult.status === "fulfilled" && stateResult.value !== null) {
      queryClient.setQueryData([NBACK_STATE_QUERY_KEY, userId], stateResult.value);
    }
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(session?.user)}>
      <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
    </ServerSessionProvider>
  );
}
