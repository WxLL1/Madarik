"use client";

import { useQuery } from "@tanstack/react-query";

import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  BlitzStateFetchError,
  fetchBlitzState,
  isRetryableBlitzStateFetchErrorCode,
} from "./fetch-blitz-state";

export const BLITZ_STATE_QUERY_KEY = "blitz-state" as const;

/**
 * Signed-in player's Speed Blitz daily run count, weekly best, and personal
 * best (GET /api/games/speed-blitz/state). Keyed with the Riyadh civil date so
 * daily cap and weekly leaderboards refresh automatically across midnight.
 * Disabled for guests so they play immediately without 401 requests.
 */
export function useBlitzState() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const riyadhToday = useRiyadhToday();

  return useQuery({
    queryKey: [BLITZ_STATE_QUERY_KEY, user?.id ?? null, riyadhToday],
    queryFn: () => fetchBlitzState(),
    enabled: !sessionPending && user !== null && riyadhToday !== null,
    staleTime: 30_000,
    retry: (failureCount, error) =>
      error instanceof BlitzStateFetchError &&
      !isRetryableBlitzStateFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
