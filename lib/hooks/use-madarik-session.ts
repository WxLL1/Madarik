"use client";

import { authClient } from "@/lib/auth-client";

/**
 * One stable session contract for client components. Better Auth's
 * `useSession` starts pending with no data and resolves after mount, so the
 * prerendered HTML and the first client render agree (hydration-safe), and
 * the session never touches localStorage.
 */
export function useMadarikSession() {
  const { data, isPending } = authClient.useSession();

  return {
    user: data?.user ?? null,
    isPending,
  };
}
