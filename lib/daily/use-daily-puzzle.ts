"use client";

import { useQuery } from "@tanstack/react-query";

import type { CivilDate } from "@/lib/game/riyadh-date";
import {
  DailyFetchError,
  fetchDailyPuzzle,
  isRetryableDailyFetchErrorCode,
} from "./fetch-daily";

export const DAILY_PUZZLE_QUERY_KEY = "daily-puzzle" as const;

/**
 * Requests today's puzzle keyed by its Riyadh calendar date, so a new day
 * always means a new key and a fresh request. The puzzle is immutable for the
 * whole day, so the cached entry is never stale; the midnight rollover prompt
 * is handled explicitly by the screen (M6.9), never by silent refetching.
 * The query stays disabled until the client knows its Riyadh date.
 */
export function useDailyPuzzle(puzzleDate: CivilDate | null) {
  return useQuery({
    queryKey: [DAILY_PUZZLE_QUERY_KEY, puzzleDate],
    queryFn: () => fetchDailyPuzzle(),
    enabled: puzzleDate !== null,
    staleTime: Infinity,
    retry: (failureCount, error) =>
      error instanceof DailyFetchError && !isRetryableDailyFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
