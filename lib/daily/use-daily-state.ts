"use client";

import { useQuery } from "@tanstack/react-query";

import type { CivilDate } from "@/lib/game/riyadh-date";
import {
  fetchDailyState,
  DailyStateFetchError,
  isRetryableDailyStateFetchErrorCode,
} from "./fetch-daily-state";

export const DAILY_STATE_QUERY_KEY = "daily-state" as const;

/**
 * The signed-in user's server-side daily state (GET /api/games/daily/state):
 * today's stored result and today's in-progress draft. The query waits for
 * the session to resolve and stays disabled for guests — a guest never issues
 * the request and the cache holds nothing fabricated. Keyed by the user id
 * and the Riyadh day so a second account signing in on the same tab (or the
 * next day) never serves stale state. A 401 surfaces as a typed UNAUTHORIZED
 * error — an honest guest state, never fabricated data.
 */
export function useDailyState(userId: string | null, puzzleDate: CivilDate | null) {
  return useQuery({
    queryKey: [DAILY_STATE_QUERY_KEY, userId, puzzleDate],
    queryFn: () => fetchDailyState(),
    enabled: userId !== null && puzzleDate !== null,
    staleTime: 30_000,
    retry: (failureCount, error) =>
      error instanceof DailyStateFetchError &&
      !isRetryableDailyStateFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
