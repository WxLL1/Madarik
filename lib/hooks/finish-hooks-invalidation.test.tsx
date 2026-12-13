import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
  postGameJson: vi.fn(),
}));

vi.mock("@/lib/api/game-post", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/game-post")>();
  return {
    ...actual,
    postGameJson: mocks.postGameJson,
  };
});

import { DAILY_STATE_QUERY_KEY } from "@/lib/daily/use-daily-state";
import { useDailyAttemptSync } from "@/lib/daily/use-daily-attempt-sync";
import { useMatrixFinish } from "@/lib/hooks/use-matrix-finish";
import { useReverseRecallFinish } from "@/lib/hooks/use-reverse-recall-finish";
import { LOGIC_NEXT_QUERY_KEY } from "@/lib/logic/use-logic-next";
import { useLogicSubmit } from "@/lib/logic/use-logic-submit";
import { useNBackFinish } from "@/lib/n-back/use-nback-finish";
import { NBACK_STATE_QUERY_KEY } from "@/lib/n-back/use-nback-state";
import {
  LEADERBOARDS_QUERY_KEY,
  ME_QUERY_KEY,
  SUDOKU_NEXT_QUERY_KEY,
} from "@/lib/query-keys";
import { useBlitzFinish } from "@/lib/speed-blitz/use-blitz-run";
import { BLITZ_STATE_QUERY_KEY } from "@/lib/speed-blitz/use-blitz-state";
import { useSudokuSubmit } from "@/lib/sudoku/use-sudoku-submit";
import { createTestQueryClient } from "@/lib/testing/react-test-utils";
import { useWordConnectionsFinish } from "@/lib/word-connections/use-word-connections-finish";
import { WORD_CONNECTIONS_NEXT_QUERY_KEY } from "@/lib/word-connections/use-word-connections-next";

const SAMPLE_RESULT_SUMMARY = {
  result_id: 1,
  base_xp: 50,
  xp_awarded: 50,
  xp_total: 250,
  xp_today: 50,
  streak: { current: 1, best: 1 },
  freezes_available: 0,
  freeze_used: false,
  challenge_credited: false,
  new_milestones: [],
  new_achievements: [],
};

const SAMPLE_BLITZ_FINISH = {
  run: {
    id: "11111111-1111-4111-8111-111111111111",
    score: 35,
    max_combo: 8,
    correct: 10,
    wrong: 1,
    week_start: "2026-12-06",
  },
  summary: SAMPLE_RESULT_SUMMARY,
};

function setupHookEnv() {
  const queryClient = createTestQueryClient();
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, invalidateSpy, wrapper };
}

describe("TanStack Query cache invalidation across all finish hooks", () => {
  beforeEach(() => {
    mocks.postGameJson.mockReset();
    mocks.postGameJson.mockResolvedValue(SAMPLE_RESULT_SUMMARY);
  });

  it("useMatrixFinish invalidates me + XP/weekly_xp/me leaderboards without busting speed_blitz", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useMatrixFinish(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ best_level: 5, session_token: "tok" });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "me"] });
    expect(keys).not.toContainEqual({
      queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"],
    });
  });

  it("useReverseRecallFinish invalidates me + XP leaderboards", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useReverseRecallFinish(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        levels_completed: 2,
        best_length: 5,
        session_token: "tok",
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"] });
  });

  it("useLogicSubmit invalidates me, XP leaderboards, and inactive logic-next queries", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useLogicSubmit(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        puzzle_id: 1,
        mapping: [
          [0, 1, 2],
          [0, 1, 2],
        ],
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
    expect(keys).toContainEqual({
      queryKey: [LOGIC_NEXT_QUERY_KEY],
      refetchType: "none",
    });
  });

  it("useNBackFinish invalidates me, nback-state, and XP leaderboards", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useNBackFinish(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        level: 2,
        correct: 18,
        decisions: 22,
        session_token: "tok",
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [NBACK_STATE_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
  });

  it("useSudokuSubmit marks sudoku-next stale without background refetch and invalidates me + XP leaderboards", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useSudokuSubmit(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        challenge_token: "tok",
        solution: [1, 2, 3, 4],
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({
      queryKey: [SUDOKU_NEXT_QUERY_KEY],
      refetchType: "none",
    });
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
  });

  it("useBlitzFinish invalidates me, blitz-state, speed_blitz leaderboard, and XP leaderboards", async () => {
    mocks.postGameJson.mockResolvedValue(SAMPLE_BLITZ_FINISH);
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useBlitzFinish(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ runId: SAMPLE_BLITZ_FINISH.run.id });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [BLITZ_STATE_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "speed_blitz"] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "weekly_xp"] });
  });

  it("useWordConnectionsFinish invalidates me, XP leaderboards, and word-connections-next", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useWordConnectionsFinish(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        puzzle_id: "11111111-1111-4111-8111-111111111111",
        outcome: "win",
        mistakes: 0,
        elapsed_ms: 45_000,
        guesses: [[1, 1, 1, 1]],
        session_token: "tok",
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
    expect(keys).toContainEqual({ queryKey: [WORD_CONNECTIONS_NEXT_QUERY_KEY] });
  });

  it("useDailyAttemptSync.finish invalidates me, daily-state, and XP leaderboards", async () => {
    const { invalidateSpy, wrapper } = setupHookEnv();
    const { result } = renderHook(() => useDailyAttemptSync(), { wrapper });

    await act(async () => {
      await result.current.finish.mutateAsync({
        outcome: "win",
        stages_passed: 6,
        total_mistakes: 0,
        elapsed_ms: 120_000,
        stages: [
          {
            stageIndex: 0,
            game: "word_connections",
            difficulty: "easy",
            passed: true,
            mistakes: 0,
            timeMs: 20_000,
          },
        ],
        session_token: "tok",
      });
    });

    const keys = invalidateSpy.mock.calls.map((call) => call[0]);
    expect(keys).toContainEqual({ queryKey: [ME_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [DAILY_STATE_QUERY_KEY] });
    expect(keys).toContainEqual({ queryKey: [LEADERBOARDS_QUERY_KEY, "xp"] });
  });
});
