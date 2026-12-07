"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect } from "react";

import type { MeResponse } from "@/lib/api/me";
import type { ClientSessionUser } from "@/lib/auth-user";
import { setServerSessionHint } from "@/lib/hooks/server-session-hint";
import { ME_QUERY_KEY } from "@/lib/query-keys";

export type { ClientSessionUser };

export interface ClientSessionHydratorProps {
  readonly user: ClientSessionUser | null;
  readonly me: MeResponse | null;
}

/**
 * Seeds the client session hint and `useMe()` TanStack Query cache as soon as
 * the root `<Suspense>` boundary streams in, keeping session resolution purely
 * server-driven without triggering post-hydration get-session / /api/me fetches
 * and without accepting raw `MadarikSession` / token fields.
 */
export function ClientSessionHydrator({ user, me }: ClientSessionHydratorProps) {
  const queryClient = useQueryClient();

  useLayoutEffect(() => {
    setServerSessionHint(user);

    if (user !== null && me !== null) {
      const key = [ME_QUERY_KEY, user.id];
      if (queryClient.getQueryData(key) === undefined) {
        queryClient.setQueryData(key, me);
      }
    }
  }, [me, queryClient, user]);

  return null;
}
