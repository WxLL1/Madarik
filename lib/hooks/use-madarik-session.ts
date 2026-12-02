"use client";

import {
  useServerSessionContext,
  useServerSessionHint,
} from "./server-session-hint";

/**
 * One stable session contract for client components. Reads the server-streamed
 * `ServerSessionContext` immediately during SSR inside resolved `<Suspense>`
 * boundaries, and defers to `serverHint` once client hydration/sign-out updates
 * it — avoiding automatic `GET /api/auth/get-session` requests on every page load.
 */
export function useMadarikSession() {
  const serverContext = useServerSessionContext();
  const serverHint = useServerSessionHint();

  if (serverHint.resolved) {
    return {
      user: serverHint.user,
      isPending: false,
    };
  }

  if (serverContext !== null && serverContext.resolved) {
    return {
      user: serverContext.user,
      isPending: false,
    };
  }

  return {
    user: null,
    isPending: true,
  };
}
