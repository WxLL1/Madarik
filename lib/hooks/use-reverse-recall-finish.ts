"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { ReverseRecallFinishRequestInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "./use-leaderboard";
import { ME_QUERY_KEY } from "./use-me";

/**
 * Signed-in Reverse Sequence Recall submission (PRD §5.15): posts
 * levels_completed and best_length to POST /api/games/reverse-recall/finish
 * via the atomic record_game_result RPC. Never auto-retries so a session is
 * recorded at most once; transient failures expose an explicit retry button.
 */
export function useReverseRecallFinish() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ReverseRecallFinishRequestInput) =>
      postGameJson("/api/games/reverse-recall/finish", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [LEADERBOARDS_QUERY_KEY, "reverse_recall"],
      });
    },
  });
}
