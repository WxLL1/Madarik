"use client";

import type { QueryClient } from "@tanstack/react-query";

import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "./use-word-connections-next";

export function clearWordConnectionsSessionCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY] });
}
