"use client";

import { authClient } from "@/lib/auth-client";
import { useServerSessionHint } from "./server-session-hint";

/**
 * One stable session contract for client components. Uses the streamed server
 * session hint as soon as available so components do not wait on a post-mount
 * GET /api/auth/get-session round-trip, while always deferring to Better Auth
 * once its live client atom resolves.
 */
export function useMadarikSession() {
  const { data, isPending } = authClient.useSession();
  const serverHint = useServerSessionHint();

  if (!isPending) {
    return {
      user: data?.user ?? null,
      isPending: false,
    };
  }

  if (serverHint.resolved) {
    return {
      user: serverHint.user,
      isPending: false,
    };
  }

  return {
    user: null,
    isPending: true,
  };
}
