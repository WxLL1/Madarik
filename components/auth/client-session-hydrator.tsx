"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect } from "react";

import type { MeResponse } from "@/lib/api/me";
import type { MadarikSession } from "@/lib/auth-session";
import { setServerSessionHint } from "@/lib/hooks/server-session-hint";
import { ME_QUERY_KEY } from "@/lib/query-keys";

interface ClientSessionHydratorProps {
  readonly session: MadarikSession | null;
  readonly me: MeResponse | null;
}

/**
 * Seeds the client session hint and `useMe()` TanStack Query cache as soon as
 * the root `<Suspense>` boundary streams in, keeping session resolution purely
 * server-driven without triggering post-hydration get-session / /api/me fetches.
 */
export function ClientSessionHydrator({
  session,
  me,
}: ClientSessionHydratorProps) {
  const queryClient = useQueryClient();

  useLayoutEffect(() => {
    setServerSessionHint(session?.user ?? null);

    if (session !== null && me !== null) {
      const key = [ME_QUERY_KEY, session.user.id];
      if (queryClient.getQueryData(key) === undefined) {
        queryClient.setQueryData(key, me);
      }
    }
  }, [me, queryClient, session]);

  return null;
}
