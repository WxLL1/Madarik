"use client";

import type { QueryClient } from "@tanstack/react-query";

import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { SUDOKU_NEXT_QUERY_KEY } from "./use-sudoku-next";

/**
 * Drops cached Sudoku puzzle/unlock responses whenever the signed-in identity
 * changes or a challenge is completed, so spent challenge_tokens and stale
 * unlock summaries can never be served again on revisit.
 */
export function clearSudokuSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [SUDOKU_NEXT_QUERY_KEY] });
}

/**
 * Evicts cached Sudoku challenge tokens/unlocks and refreshes account summary
 * and Sudoku leaderboard queries immediately after a signed-in solve lands.
 */
export function invalidateSudokuAfterSolve(queryClient: QueryClient): void {
  clearSudokuSessionCache(queryClient);
  void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
  void queryClient.invalidateQueries({
    queryKey: [LEADERBOARDS_QUERY_KEY, "sudoku"],
  });
}
