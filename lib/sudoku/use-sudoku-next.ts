"use client";

import { useQuery } from "@tanstack/react-query";

import type { SudokuSize } from "@/lib/game/sudoku";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchSudokuNext,
  isRetryableSudokuFetchErrorCode,
  SudokuFetchError,
} from "./fetch-sudoku-next";

export const SUDOKU_NEXT_QUERY_KEY = "sudoku-next" as const;

/**
 * Loads one approved Sudoku puzzle for the active size and round. Waiting on
 * session resolution prevents a guest fetch from racing before cookies hydrate;
 * keying by user id isolates guest and signed-in caches; infinite staleTime
 * ensures an active board is never swapped mid-game on focus or revalidation.
 */
export function useSudokuNext(size: SudokuSize, round: number) {
  const { user, isPending: sessionPending } = useMadarikSession();

  return useQuery({
    queryKey: [SUDOKU_NEXT_QUERY_KEY, user?.id ?? null, size, round],
    queryFn: () => fetchSudokuNext(size),
    enabled: !sessionPending,
    staleTime: Infinity,
    retry: (failureCount, error) =>
      error instanceof SudokuFetchError && !isRetryableSudokuFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
