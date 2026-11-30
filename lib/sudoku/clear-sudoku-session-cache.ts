"use client";

import type { QueryClient } from "@tanstack/react-query";

import { SUDOKU_NEXT_QUERY_KEY } from "./use-sudoku-next";

/**
 * Drops cached Sudoku puzzle/unlock responses whenever the signed-in identity
 * changes so one account's unlock progression or solved pool never bleeds into
 * another session or a guest state.
 */
export function clearSudokuSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [SUDOKU_NEXT_QUERY_KEY] });
}
