"use client";

import { useQuery } from "@tanstack/react-query";

import { NBACK_STATE_QUERY_KEY } from "@/lib/query-keys";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchNBackState,
  isRetryableNBackStateFetchErrorCode,
  NBackStateFetchError,
} from "./fetch-nback-state";

export { NBACK_STATE_QUERY_KEY };

/**
 * Signed-in player's N-Back unlock ceiling and qualifying 2-Back session
 * progress (GET /api/games/n-back/state). Disabled for guests so they play
 * 2-Back instantly with zero server requests.
 */
export function useNBackState() {
  const { user, isPending: sessionPending } = useMadarikSession();

  return useQuery({
    queryKey: [NBACK_STATE_QUERY_KEY, user?.id ?? null],
    queryFn: () => fetchNBackState(),
    enabled: !sessionPending && user !== null,
    staleTime: 30_000,
    retry: (failureCount, error) =>
      error instanceof NBackStateFetchError &&
      !isRetryableNBackStateFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
