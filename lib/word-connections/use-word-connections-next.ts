"use client";

import { useQuery } from "@tanstack/react-query";

import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchWordConnectionsNext,
  isRetryableWordConnectionsFetchErrorCode,
  WORD_CONNECTIONS_NEXT_QUERY_KEY,
  WordConnectionsFetchError,
} from "./fetch-word-connections-next";

export { WORD_CONNECTIONS_NEXT_QUERY_KEY };
const STALE_TIME_MS = 12 * 60 * 60 * 1000;

export function useWordConnectionsNext(
  round: number,
  excludeId: string | null,
  options?: { readonly enabled?: boolean },
) {
  const { user, isPending: sessionPending } = useMadarikSession();
  const enabled = options?.enabled ?? true;

  return useQuery({
    queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY, user?.id ?? null, round],
    queryFn: () => fetchWordConnectionsNext({ excludeId }),
    enabled: !sessionPending && enabled,
    staleTime: STALE_TIME_MS,
    retry: (failureCount, error) =>
      error instanceof WordConnectionsFetchError &&
      !isRetryableWordConnectionsFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
