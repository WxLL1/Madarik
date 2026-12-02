import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { LogicSurface } from "@/components/logic-grid/logic-surface";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchLogicNextForUser } from "@/lib/api/user-state-server";
import { getSession } from "@/lib/auth-session";
import { LOGIC_NEXT_QUERY_KEY } from "@/lib/logic/fetch-logic-next";
import { createQueryClient } from "@/lib/query-client";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

export function LogicPrefetchFallback() {
  return (
    <LogicSurface wide aria-busy="true" aria-label="الألغاز المنطقية">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold leading-snug">الألغاز المنطقية</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.
        </p>
      </div>
      <div className="flex flex-col gap-4" aria-hidden="true">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
      <p className="sr-only">جارٍ تحميل اللغز المنطقي…</p>
    </LogicSurface>
  );
}

export async function LogicPrefetch({
  children,
}: {
  readonly children: ReactNode;
}) {
  await connection();
  const queryClient = createQueryClient();

  let userId: string | null = null;
  try {
    const session = await getSession();
    userId = session?.user.id ?? null;
  } catch {
    userId = null;
  }

  try {
    const result = await fetchLogicNextForUser({
      client: createSupabaseServiceRoleClient(),
      userId,
      requestedSize: null,
      requestedId: null,
    });
    if (result.ok) {
      queryClient.setQueryData(
        [LOGIC_NEXT_QUERY_KEY, userId, "all", null, 0],
        result.data,
      );
    }
  } catch {
    // Client query surfaces retry UI cleanly on transient failure.
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
  );
}
