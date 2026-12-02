"use client";

import type { QueryClient } from "@tanstack/react-query";

import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "@/lib/query-keys";

export function clearWordConnectionsSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY] });
}
