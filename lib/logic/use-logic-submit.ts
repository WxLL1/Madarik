"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { LOGIC_NEXT_QUERY_KEY } from "./use-logic-next";

/**
 * Signed-in Logic Grid submission (PRD §5.13): validates the extracted primary
 * mapping against the stored unique solution server-side and records
 * progression atomically via record_game_result. Never auto-retries so writes
 * cannot double-submit; transient failures expose an explicit retry button.
 */
export function useLogicSubmit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      readonly puzzle_id: number;
      readonly mapping: readonly (readonly number[])[];
    }) => postGameJson("/api/games/logic/submit", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [LEADERBOARDS_QUERY_KEY, "logic_grid"],
      });
      void queryClient.invalidateQueries({
        queryKey: [LOGIC_NEXT_QUERY_KEY],
        refetchType: "none",
      });
    },
  });
}
