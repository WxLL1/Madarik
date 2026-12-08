"use client";

import { useQuery } from "@tanstack/react-query";

import type { SudokuSize } from "@/lib/game/sudoku-core";
import { SUDOKU_NEXT_QUERY_KEY } from "@/lib/query-keys";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchSudokuNext,
  isRetryableSudokuFetchErrorCode,
  SudokuFetchError,
} from "./fetch-sudoku-next";

export { SUDOKU_NEXT_QUERY_KEY };
const SUDOKU_NEXT_STALE_TIME_MS = 12 * 60 * 60 * 1000;

/**
 * Loads one on-demand Sudoku puzzle for the active size and round. Waiting on
 * session resolution prevents a guest fetch from racing before cookies hydrate;
 * keying by user id isolates guest and signed-in caches; a 12-hour staleTime
 * keeps an active board stable across focus/revalidation while staying well
 * inside the server's 24-hour challenge_token window.
 */
export function useSudokuNext(
  size: SudokuSize,
  round: number,
  options?: { readonly enabled?: boolean },
) {
  const { user, isPending: sessionPending } = useMadarikSession();
  const enabled = options?.enabled ?? true;

  return useQuery({
    queryKey: [SUDOKU_NEXT_QUERY_KEY, user?.id ?? null, size, round],
    queryFn: () => fetchSudokuNext(size),
    enabled: !sessionPending && enabled,
    staleTime: SUDOKU_NEXT_STALE_TIME_MS,
    retry: (failureCount, error) =>
      error instanceof SudokuFetchError && !isRetryableSudokuFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
