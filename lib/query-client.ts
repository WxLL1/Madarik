import { QueryClient } from "@tanstack/react-query";

/** Builds the TanStack Query client with Madarik's defaults. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Typed fetchers (lib/hooks, lib/daily) own their retry policy per
        // code; the default fails fast instead of hammering 4xx endpoints.
        retry: false,
        // Freshness is driven by navigation and explicit invalidation, never
        // silent refetching (the daily screen's midnight prompt relies on it).
        refetchOnWindowFocus: false,
      },
    },
  });
}
