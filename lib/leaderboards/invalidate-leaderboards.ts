import type { QueryClient } from "@tanstack/react-query";

import { LEADERBOARDS_QUERY_KEY } from "@/lib/query-keys";

/**
 * Invalidates cumulative XP, Weekly XP, and personalized ranking queries after
 * a game finishes; only Speed Blitz runs also invalidate the `speed_blitz`
 * board so other games never bust its cache.
 */
export function invalidateGameLeaderboards(
  queryClient: QueryClient,
  options?: { readonly includeSpeedBlitz?: boolean },
): void {
  void queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
  void queryClient.invalidateQueries({
    queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"],
  });
  if (options?.includeSpeedBlitz) {
    void queryClient.invalidateQueries({
      queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"],
    });
  }
  void queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY, "me"] });
}
