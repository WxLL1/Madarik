import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { fetchCachedWordConnectionsNextForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { createQueryClient } from "@/lib/query-client";
import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "@/lib/query-keys";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function WordConnectionsPrefetchFallback() {
  return (
    <section
      aria-busy="true"
      aria-label="الربط اللغوي"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-start gap-4 px-4 py-5 sm:justify-center sm:gap-6 sm:py-8 lg:max-w-5xl"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xl font-bold leading-snug">الربط اللغوي</p>
        <Skeleton className="h-11 w-24 rounded-lg" aria-hidden="true" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>
        <div className="flex flex-col gap-4 lg:min-h-105" aria-hidden="true">
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 16 }, (_, index) => (
              <Skeleton key={index} className="min-h-19 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-5 w-36" />
          <div className="flex items-center justify-end gap-2">
            <Skeleton className="h-11 w-20 rounded-lg" />
            <Skeleton className="h-11 w-24 rounded-lg" />
          </div>
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل لغز الربط اللغوي…</p>
    </section>
  );
}

export async function WordConnectionsPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const today = getRiyadhToday(new Date());
  const queryClient = createQueryClient();

  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }
  const userId = session?.user.id ?? null;

  try {
    const data = await fetchCachedWordConnectionsNextForUser({
      client: createSupabaseServiceRoleClient(),
      userId,
      today,
    });
    if (data !== null) {
      queryClient.setQueryData([WORD_CONNECTIONS_NEXT_QUERY_KEY, userId, 0], data);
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
