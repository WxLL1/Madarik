"use client";

import { useLayoutEffect } from "react";

import type { ClientSessionUser } from "@/lib/auth-user";
import { setServerSessionHint } from "@/lib/hooks/server-session-hint";

export type { ClientSessionUser };

export interface ClientSessionHydratorProps {
  readonly user: ClientSessionUser | null;
}

/**
 * Seeds the client session hint as soon as the root `<Suspense>` boundary
 * streams in, keeping session resolution server-driven without triggering
 * post-hydration `get-session` fetches and without accepting raw
 * `MadarikSession` / token fields or duplicating full `MeResponse` payloads.
 */
export function ClientSessionHydrator({ user }: ClientSessionHydratorProps) {
  useLayoutEffect(() => {
    setServerSessionHint(user);
  }, [user]);

  return null;
}
