"use client";

import type { QueryClient } from "@tanstack/react-query";

import { invalidateGameLeaderboards } from "@/lib/leaderboards/invalidate-leaderboards";
import { ME_QUERY_KEY, SUDOKU_NEXT_QUERY_KEY } from "@/lib/query-keys";

/**
 * Drops cached Sudoku puzzle/unlock responses whenever the signed-in identity
 * changes or a challenge is completed, so spent challenge_tokens and stale
 * unlock summaries can never be served again on revisit.
 */
export function clearSudokuSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [SUDOKU_NEXT_QUERY_KEY] });
}

/**
 * Marks cached Sudoku queries stale without background refetching while the
 * result screen is mounted (SudokuScreen evicts spent tokens once disabled)
 * and refreshes account summary and XP leaderboard queries after a solve.
 */
export function invalidateSudokuAfterSolve(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({
    queryKey: [SUDOKU_NEXT_QUERY_KEY],
    refetchType: "none",
  });
  void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
  invalidateGameLeaderboards(queryClient);
}
