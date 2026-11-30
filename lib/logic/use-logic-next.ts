"use client";

import { useQuery } from "@tanstack/react-query";

import type { LogicGridSize } from "@/lib/game/logic-grid";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchLogicNext,
  isRetryableLogicFetchErrorCode,
  LogicFetchError,
} from "./fetch-logic-next";

export const LOGIC_NEXT_QUERY_KEY = "logic-next" as const;

export interface UseLogicNextParams {
  readonly size: LogicGridSize | null;
  readonly puzzleId: number | null;
  readonly round: number;
}

/**
 * Loads one approved Logic Grid puzzle and the picker catalog. Waiting on
 * session resolution prevents a guest fetch from racing before cookies hydrate;
 * keying by user id isolates guest and signed-in solved flags; infinite
 * staleTime keeps an active board untouched mid-solve.
 */
export function useLogicNext({ size, puzzleId, round }: UseLogicNextParams) {
  const { user, isPending: sessionPending } = useMadarikSession();

  return useQuery({
    queryKey: [
      LOGIC_NEXT_QUERY_KEY,
      user?.id ?? null,
      size ?? "all",
      puzzleId ?? null,
      round,
    ],
    queryFn: () => fetchLogicNext({ size, puzzleId }),
    enabled: !sessionPending,
    staleTime: Infinity,
    retry: (failureCount, error) =>
      error instanceof LogicFetchError && !isRetryableLogicFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
