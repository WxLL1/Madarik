"use client";

import { useQuery } from "@tanstack/react-query";

import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import type { LeaderboardGame } from "@/lib/api/leaderboards";

import {
  fetchLeaderboard,
  LeaderboardFetchError,
  isRetryableLeaderboardFetchErrorCode,
} from "./fetch-leaderboard";

export const LEADERBOARDS_QUERY_KEY = "leaderboards" as const;

/**
 * One public board (GET /api/leaderboards) under its fixed conditions
 * (PRD §5.11). Keyed by game, category, and the client's Riyadh day: the
 * Speed Blitz board is resolved server-side to the current weekly window, so
 * a new Riyadh day must mean a new key and the Sunday rollover refetches.
 * Disabled until the Riyadh date is known after hydration (never baked into
 * the prerendered HTML). Guests fetch freely — boards are public.
 */
export function useLeaderboard(game: LeaderboardGame, category: string | null) {
  const riyadhToday = useRiyadhToday();

  return useQuery({
    queryKey: [LEADERBOARDS_QUERY_KEY, game, category, riyadhToday],
    queryFn: () => fetchLeaderboard(game, category),
    enabled: riyadhToday !== null,
    staleTime: 60_000,
    retry: (failureCount, error) =>
      error instanceof LeaderboardFetchError &&
      !isRetryableLeaderboardFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
