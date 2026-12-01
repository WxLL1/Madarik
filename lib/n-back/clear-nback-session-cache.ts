"use client";

import type { QueryClient } from "@tanstack/react-query";

import { NBACK_STATE_QUERY_KEY } from "./use-nback-state";

/**
 * Drops cached N-Back unlock/session state whenever the signed-in identity
 * changes so one account's promotion level never bleeds into another session
 * or a guest state.
 */
export function clearNBackSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [NBACK_STATE_QUERY_KEY] });
}
