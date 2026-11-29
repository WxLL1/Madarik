"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dailyDraftResponseSchema } from "@/lib/api/daily-state";
import type { DailyDraftInput, DailyFinishInput } from "@/lib/api/game-payloads";
import { GamePostError, postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { DAILY_STATE_QUERY_KEY } from "./use-daily-state";

/**
 * The signed-in session's two writes (PRD §5.1): the draft upsert after every
 * non-terminal submission — restore survives a reload without localStorage —
 * and the finish post that records the result server-side. Draft failures are
 * retried silently and never disturb play (the memory attempt keeps driving
 * the board); a finish failure surfaces on the result screen as an honest
 * retry affordance. Both invalidations land only on finish success: the
 * server's state and the user's streak/xp are then the fresh truth.
 */
export function useDailyAttemptSync() {
  const queryClient = useQueryClient();

  const draftSync = useMutation({
    mutationFn: (input: DailyDraftInput) =>
      postGameJson("/api/games/daily/draft", input, dailyDraftResponseSchema),
    retry: 2,
  });

  const finish = useMutation({
    mutationFn: (input: DailyFinishInput) =>
      postGameJson("/api/games/daily/finish", input, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [DAILY_STATE_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
    },
    onError: (error) => {
      /* Another device (or an earlier tab) already recorded today: the
       * server's stored result is the truth and replaces the local one. */
      if (error instanceof GamePostError && error.code === "DAILY_RESULT_EXISTS") {
        void queryClient.invalidateQueries({
          queryKey: [DAILY_STATE_QUERY_KEY],
        });
      }
    },
  });

  return { draftSync, finish };
}
