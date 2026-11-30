"use client";

import type { QueryClient } from "@tanstack/react-query";

import { LOGIC_NEXT_QUERY_KEY } from "./use-logic-next";

/**
 * Drops cached Logic Grid puzzle/catalog responses whenever the signed-in
 * identity changes so one account's solved indicators or repeat state never
 * bleed into another session or a guest state.
 */
export function clearLogicSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [LOGIC_NEXT_QUERY_KEY] });
}
