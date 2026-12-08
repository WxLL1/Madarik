import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { LEADERBOARDS_QUERY_KEY } from "@/lib/hooks/use-leaderboard";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import {
  clearSudokuSessionCache,
  invalidateSudokuAfterSolve,
} from "./clear-sudoku-session-cache";
import { SUDOKU_NEXT_QUERY_KEY } from "./use-sudoku-next";

describe("Sudoku query cache helpers", () => {
  it("clearSudokuSessionCache removes only cached sudoku-next queries", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData([SUDOKU_NEXT_QUERY_KEY, "user-1", 4, 0], {
      puzzle: { challenge_token: "spent-token" },
    });
    queryClient.setQueryData([SUDOKU_NEXT_QUERY_KEY, null, 4, 0], {
      puzzle: { challenge_token: "guest-token" },
    });
    queryClient.setQueryData([ME_QUERY_KEY, "user-1"], { totalXp: 40 });

    clearSudokuSessionCache(queryClient);

    expect(
      queryClient.getQueryData([SUDOKU_NEXT_QUERY_KEY, "user-1", 4, 0]),
    ).toBeUndefined();
    expect(
      queryClient.getQueryData([SUDOKU_NEXT_QUERY_KEY, null, 4, 0]),
    ).toBeUndefined();
    expect(queryClient.getQueryData([ME_QUERY_KEY, "user-1"])).toEqual({ totalXp: 40 });
  });

  it("invalidateSudokuAfterSolve marks sudoku-next stale with refetchType none and invalidates me + xp/weekly_xp/me leaderboards", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData([SUDOKU_NEXT_QUERY_KEY, "user-1", 4, 0], {
      puzzle: { challenge_token: "spent-token" },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateSudokuAfterSolve(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [SUDOKU_NEXT_QUERY_KEY],
      refetchType: "none",
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [ME_QUERY_KEY] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "xp"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "me"],
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"],
    });
    expect(
      queryClient.getQueryState([SUDOKU_NEXT_QUERY_KEY, "user-1", 4, 0])?.isInvalidated,
    ).toBe(true);
  });
});
