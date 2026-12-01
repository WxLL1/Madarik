"use client";

import type { QueryClient } from "@tanstack/react-query";

import { BLITZ_STATE_QUERY_KEY } from "./use-blitz-state";

/**
 * Drops cached Speed Blitz daily-run / weekly-best state whenever the signed-in
 * identity changes so one account's counts never carry into another session.
 */
export function clearBlitzSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [BLITZ_STATE_QUERY_KEY] });
}
