"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { WordConnectionsFinishRequestInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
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
      void queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY] });
      void queryClient.invalidateQueries({
        queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY],
      });
    },
  });
}
