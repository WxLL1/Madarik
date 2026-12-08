"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { WordConnectionsFinishRequestInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { invalidateGameLeaderboards } from "@/lib/leaderboards/invalidate-leaderboards";
import { ME_QUERY_KEY } from "@/lib/query-keys";
import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "./use-word-connections-next";

export function useWordConnectionsFinish() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: WordConnectionsFinishRequestInput) =>
      postGameJson(
        "/api/games/word-connections/finish",
        input,
        gameResultSummarySchema,
      ),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      invalidateGameLeaderboards(queryClient);
      void queryClient.invalidateQueries({
        queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY],
      });
    },
  });
}
