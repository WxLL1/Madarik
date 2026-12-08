"use client";

import type { QueryClient } from "@tanstack/react-query";

import { clearDailySessionCache } from "@/lib/daily/clear-daily-session-cache";
import { clearWordConnectionsSessionCache } from "@/lib/word-connections/clear-word-connections-session-cache";
import { LEADERBOARDS_QUERY_KEY, ME_QUERY_KEY } from "@/lib/query-keys";
import { clearLogicSessionCache } from "@/lib/logic/clear-logic-session-cache";
import { clearNBackSessionCache } from "@/lib/n-back/clear-nback-session-cache";
import { clearBlitzSessionCache } from "@/lib/speed-blitz/clear-blitz-session-cache";
import { clearSudokuSessionCache } from "@/lib/sudoku/clear-sudoku-session-cache";

/**
 * Drops every account-scoped query and in-memory attempt across sign-in,
 * sign-up, and sign-out so one player's numbers can never bleed into another
 * session or guest state.
 */
export function clearAllAccountSessionCaches(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [ME_QUERY_KEY] });
  queryClient.removeQueries({ queryKey: [LEADERBOARDS_QUERY_KEY, "me"] });
  clearDailySessionCache(queryClient);
  clearWordConnectionsSessionCache(queryClient);
  clearSudokuSessionCache(queryClient);
  clearLogicSessionCache(queryClient);
  clearNBackSessionCache(queryClient);
  clearBlitzSessionCache(queryClient);
}
