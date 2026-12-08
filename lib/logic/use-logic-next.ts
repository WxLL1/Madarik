"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import {
  fetchLogicNext,
  isRetryableLogicFetchErrorCode,
  LOGIC_NEXT_QUERY_KEY,
  LogicFetchError,
} from "./fetch-logic-next";

export { LOGIC_NEXT_QUERY_KEY };

export interface UseLogicNextParams {
  readonly size: LogicGridSize | null;
  readonly puzzleId: number | null;
  readonly round: number;
}

export function buildLogicNextQueryKey({
  userId,
  size,
  puzzleId,
  round,
}: {
  readonly userId: string | null;
  readonly size: LogicGridSize | null;
  readonly puzzleId: number | null;
  readonly round: number;
}) {
  return [
    LOGIC_NEXT_QUERY_KEY,
    userId,
    puzzleId !== null ? "by-id" : (size ?? "all"),
    puzzleId ?? null,
    puzzleId !== null ? 0 : round,
  ] as const;
}

/**
 * Loads one approved Logic Grid puzzle and the picker catalog. Waiting on
 * session resolution prevents a guest fetch from racing before cookies hydrate;
 * keying by user id isolates guest and signed-in solved flags; infinite
 * staleTime keeps an active board untouched mid-solve and makes revisiting a
 * picked puzzle instant.
 */
export function useLogicNext({ size, puzzleId, round }: UseLogicNextParams) {
  const { user, isPending: sessionPending } = useMadarikSession();

  return useQuery({
    queryKey: buildLogicNextQueryKey({
      userId: user?.id ?? null,
      size,
      puzzleId,
      round,
    }),
    queryFn: () => fetchLogicNext({ size: puzzleId !== null ? null : size, puzzleId }),
    enabled: !sessionPending,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      error instanceof LogicFetchError && !isRetryableLogicFetchErrorCode(error.code)
        ? false
        : failureCount < 2,
  });
}
