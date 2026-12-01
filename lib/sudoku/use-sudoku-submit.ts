"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";

/**
 * Signed-in Sudoku submission (PRD §5.12): verifies the signed challenge_token
 * and solution SHA-256 hash server-side and records progression atomically via
 * record_game_result. Never auto-retries so a write never double-submits;
 * transient failures surface an explicit retry button.
 */
export function useSudokuSubmit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      readonly challenge_token: string;
      readonly solution: readonly number[];
    }) => postGameJson("/api/games/sudoku/submit", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [LEADERBOARDS_QUERY_KEY, "sudoku"],
      });
    },
  });
}
