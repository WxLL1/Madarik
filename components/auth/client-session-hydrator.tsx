"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect } from "react";

import type { MeResponse } from "@/lib/api/me";
import type { MadarikSession } from "@/lib/auth-session";
import { authClient } from "@/lib/auth-client";
import { ME_QUERY_KEY } from "@/lib/hooks/fetch-me";
import { setServerSessionHint } from "@/lib/hooks/server-session-hint";

interface ClientSessionHydratorProps {
  readonly session: MadarikSession | null;
  readonly me: MeResponse | null;
}

/**
 * Seeds the client session hint, Better Auth's client session atom, and the
 * `useMe()` TanStack Query cache as soon as the root `<Suspense>` boundary
 * streams in, avoiding sequential post-hydration get-session -> /api/me fetches.
 */
export function ClientSessionHydrator({
  session,
  me,
}: ClientSessionHydratorProps) {
  const queryClient = useQueryClient();

  useLayoutEffect(() => {
    setServerSessionHint(session?.user ?? null);

    if (session !== null) {
      const hydrator = (
        authClient as unknown as {
          hydrateSession?: (value: MadarikSession) => void;
        }
      ).hydrateSession;
      hydrator?.(session);

      if (me !== null) {
        const key = [ME_QUERY_KEY, session.user.id];
        if (queryClient.getQueryData(key) === undefined) {
          queryClient.setQueryData(key, me);
        }
      }
    }
  }, [me, queryClient, session]);

  return null;
}
