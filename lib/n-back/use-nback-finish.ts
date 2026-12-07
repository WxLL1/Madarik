"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { NBackFinishRequestInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { NBACK_STATE_QUERY_KEY } from "./use-nback-state";

/**
 * Signed-in N-Back session submission (PRD §5.14): posts level, correct
 * count, and decision count to POST /api/games/n-back/finish through the
 * atomic record_game_result RPC. Never auto-retries so a session is never
 * double-recorded; transient failures expose an explicit retry affordance.
 */
export function useNBackFinish() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: NBackFinishRequestInput) =>
      postGameJson("/api/games/n-back/finish", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [NBACK_STATE_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [LEADERBOARDS_QUERY_KEY, "n_back"],
      });
    },
  });
}
