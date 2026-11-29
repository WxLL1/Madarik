"use client";

import type { QueryClient } from "@tanstack/react-query";

import { useDailyAttemptStore } from "./daily-attempt-store";
import { DAILY_STATE_QUERY_KEY } from "./use-daily-state";

/**
 * Clears every daily-session artifact when the signed-in identity changes:
 * the server state cache (keyed by user id and day) and the memory attempt.
 * Called beside the me-cache cleanup in sign-in, sign-up, and sign-out, so no
 * account's daily data can ever surface into another account's or a guest's
 * view. The memory attempt is not progress — it dies with the session, and a
 * signed-in user's restore comes from the server draft.
 */
export function clearDailySessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [DAILY_STATE_QUERY_KEY] });
  useDailyAttemptStore.getState().actions.clearDailyAttempt();
}
