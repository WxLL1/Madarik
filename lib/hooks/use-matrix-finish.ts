"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { MatrixFinishRequestInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "./use-leaderboard";
import { ME_QUERY_KEY } from "./use-me";

/**
 * The signed-in practice game's one write (PRD §5.2: the best level is stored
 * server-side): the finish post through the atomic record_game_result rpc,
 * then the me + matrix leaderboard invalidations that refresh recorded scores
 * everywhere. A failure is never retried automatically — a repeat post would be
 * a real, distinct game — and surfaces on the game-over screen as an honest
 * retry affordance. Guests never issue it: nothing is saved for them (PRD §5.6).
 */
export function useMatrixFinish() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: MatrixFinishRequestInput) =>
      postGameJson("/api/games/matrix/finish", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [LEADERBOARDS_QUERY_KEY, "matrix"],
      });
    },
  });
}
