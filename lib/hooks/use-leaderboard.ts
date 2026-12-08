"use client";

import { useQuery } from "@tanstack/react-query";

import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import type { LeaderboardGame } from "@/lib/api/leaderboards";

import {
  fetchLeaderboard,
  fetchLeaderboardMe,
  LEADERBOARDS_QUERY_KEY,
  LeaderboardFetchError,
  isRetryableLeaderboardFetchErrorCode,
} from "./fetch-leaderboard";

export { LEADERBOARDS_QUERY_KEY };

/**
 * One public board (GET /api/leaderboards) under its fixed conditions
 * (PRD §5.11). Keyed by game, category, and the client's Riyadh day: the
 * Speed Blitz board is resolved server-side to the current weekly window, so
 * a new Riyadh day must mean a new key and the Sunday rollover refetches.
 * Disabled until the Riyadh date is known after hydration (never baked into
 * the prerendered HTML). Guests fetch freely — boards are public.
 */
export function useLeaderboard(
  game: LeaderboardGame,
  category: string | null,
  options: { readonly enabled?: boolean } = {},
) {
  const riyadhToday = useRiyadhToday();
  const enabled = (options.enabled ?? true) && riyadhToday !== null;

  return useQuery({
    queryKey: [LEADERBOARDS_QUERY_KEY, game, category, riyadhToday],
    queryFn: () => fetchLeaderboard(game, category),
    enabled,
    staleTime: 60_000,
    retry: (failureCount, error) =>
      error instanceof LeaderboardFetchError &&
      !isRetryableLeaderboardFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}

/**
 * Signed-in caller's personalized rank and Top-20 self-row index across all
 * leaderboards (GET /api/leaderboards/me), scoped to `userId` and Riyadh day.
 */
export function useLeaderboardMe(options: { readonly enabled?: boolean } = {}) {
  const { user, isPending } = useMadarikSession();
  const userId = user?.id ?? null;
  const riyadhToday = useRiyadhToday();
  const enabled =
    (options.enabled ?? true) && !isPending && userId !== null && riyadhToday !== null;

  return useQuery({
    queryKey: [LEADERBOARDS_QUERY_KEY, "me", userId, riyadhToday],
    queryFn: () => fetchLeaderboardMe(),
    enabled,
    staleTime: 60_000,
    retry: (failureCount, error) =>
      error instanceof LeaderboardFetchError &&
      !isRetryableLeaderboardFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
