"use client";

import { useQuery } from "@tanstack/react-query";

import { useMadarikSession } from "./use-madarik-session";
import {
  fetchMe,
  isRetryableMeFetchErrorCode,
  ME_QUERY_KEY,
  MeFetchError,
} from "./fetch-me";

export { ME_QUERY_KEY };

/**
 * The signed-in user's server progress (GET /api/me). The query waits for the
 * session to resolve and stays disabled for guests, so a guest never issues
 * the request and the cache holds nothing fabricated. Keyed by the session's
 * user id so a second account signing in on the same tab never serves the
 * first account's numbers. A 401 (expired session) surfaces as a typed
 * UNAUTHORIZED error — an honest guest state, never fabricated data.
 */
export function useMe(options?: { readonly enabled?: boolean }) {
  const { user, isPending } = useMadarikSession();

  return useQuery({
    queryKey: [ME_QUERY_KEY, user?.id ?? null],
    queryFn: () => fetchMe(),
    enabled: (options?.enabled ?? true) && !isPending && user !== null,
    staleTime: 30_000,
    retry: (failureCount, error) =>
      error instanceof MeFetchError && !isRetryableMeFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
