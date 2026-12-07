"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dailyDraftResponseSchema } from "@/lib/api/daily-state";
import type {
  DailyDraftRequestInput,
  DailyFinishRequestInput,
} from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { DAILY_STATE_QUERY_KEY } from "@/lib/daily/use-daily-state";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";

/**
 * Server write path for signed-in /daily runs: saves stage-by-stage drafts
 * to `/api/games/daily/draft` and posts the completed 6-stage bundle to
 * `/api/games/daily/finish`.
 */
export function useDailyAttemptSync() {
  const queryClient = useQueryClient();

  const draftSync = useMutation({
    mutationFn: (draft: DailyDraftRequestInput) =>
      postGameJson("/api/games/daily/draft", draft, dailyDraftResponseSchema),
    retry: 2,
  });

  const finish = useMutation({
    mutationFn: (body: DailyFinishRequestInput) =>
      postGameJson("/api/games/daily/finish", body, gameResultSummarySchema),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [DAILY_STATE_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [LEADERBOARDS_QUERY_KEY] });
    },
  });

  return { draftSync, finish };
}
