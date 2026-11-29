"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

/** Builds the client with Madarik's defaults; exported for tests. */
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

/** Creates the client exactly once per browser session, never per render. */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
