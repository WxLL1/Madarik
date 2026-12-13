import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchDailyPuzzle: vi.fn(),
  fetchDailyState: vi.fn(),
  getRiyadhToday: vi.fn(),
  getNextRiyadhMidnight: vi.fn(),
  useRiyadhToday: vi.fn(),
  requestGuestStartToken: vi.fn(async () => null),
  trackGameStarted: vi.fn(),
  trackGameFinished: vi.fn(),
  trackDailyStageCompleted: vi.fn(),
  trackDailyStageSkipped: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/game/confetti", () => ({
  fireWinConfetti: vi.fn(),
  fireMadarikConfetti: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/analytics/track-analytics-event", () => ({
  trackGameStarted: mocks.trackGameStarted,
  trackGameFinished: mocks.trackGameFinished,
  trackDailyStageCompleted: mocks.trackDailyStageCompleted,
  trackDailyStageSkipped: mocks.trackDailyStageSkipped,
  trackAuthCtaClicked: vi.fn(),
  trackShareClicked: vi.fn(),
}));

vi.mock("@/lib/hooks/use-guest-claim-flow", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/hooks/use-guest-claim-flow")>();
  return {
    ...actual,
    requestGuestStartToken: mocks.requestGuestStartToken,
  };
});

vi.mock("@/lib/daily/fetch-daily", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/daily/fetch-daily")>();
  return {
    ...actual,
    fetchDailyPuzzle: mocks.fetchDailyPuzzle,
  };
});

vi.mock("@/lib/daily/fetch-daily-state", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/daily/fetch-daily-state")>();
  return {
    ...actual,
    fetchDailyState: mocks.fetchDailyState,
  };
});

vi.mock("@/lib/daily/use-riyadh-today", () => ({
  useRiyadhToday: mocks.useRiyadhToday,
}));

vi.mock("@/lib/game/riyadh-date", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/game/riyadh-date")>();
  return {
    ...actual,
    getRiyadhToday: mocks.getRiyadhToday,
    getNextRiyadhMidnight: mocks.getNextRiyadhMidnight,
  };
});

import type { DailyBundlePayload, DailyStageOutcome } from "@/lib/game/daily-bundle";
import { DAILY_STAGE_GAMES } from "@/lib/game/daily-constants";
import { useDailyAttemptStore } from "@/lib/daily/daily-attempt-store";
import {
  clearServerSessionHint,
  ServerSessionProvider,
} from "@/lib/hooks/server-session-hint";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import { renderWithQueryClient } from "@/lib/testing/react-test-utils";
import { DailyScreen } from "./daily-screen";

const SAMPLE_BUNDLE: DailyBundlePayload = {
  number: 17,
  date: "2026-12-09",
  stages: [
    {
      stageIndex: 0,
      game: "word_connections",
      difficulty: "easy",
      maxMistakes: 5,
      puzzle: createTestPuzzle(),
    },
    {
      stageIndex: 1,
      game: "matrix",
      difficulty: "hard",
      gridSize: 5,
      litCount: 8,
      maxAttempts: 2,
      patterns: [
        [0, 1, 2, 3, 4, 5, 6, 7],
        [1, 2, 3, 4, 5, 6, 7, 8],
      ],
    },
    {
      stageIndex: 2,
      game: "sudoku",
      difficulty: "medium",
      size: 6,
      sudokuDifficulty: 1,
      givens: Array.from({ length: 36 }, (_, idx) => (idx === 0 ? 1 : 0)),
    },
    {
      stageIndex: 3,
      game: "logic_grid",
      difficulty: "easy",
      puzzleId: 10,
      size: 3,
      title: "لغز تجريبي",
      payload: {
        title: "لغز تجريبي",
        categories: [
          { label: "الاسم", items: ["أحمد", "بدر", "سعيد"] },
          { label: "المدينة", items: ["الرياض", "جدة", "مكة"] },
          { label: "اللون", items: ["أحمر", "أزرق", "أخضر"] },
        ],
        clues: [
          {
            text: "أحمد من الرياض",
            relation: { kind: "is", category: 1, item: 0, primary: 0 },
          },
        ],
      },
    },
    {
      stageIndex: 4,
      game: "n_back",
      difficulty: "hard",
      level: 3,
      stepCount: 18,
      targetCount: 4,
      passAccuracy: 75,
      sequence: Array.from({ length: 18 }, () => "أ"),
    },
    {
      stageIndex: 5,
      game: "reverse_recall",
      difficulty: "medium",
      length: 5,
      maxAttempts: 3,
      sequences: [
        [1, 2, 3, 4, 5],
        [5, 4, 3, 2, 1],
        [2, 3, 4, 5, 6],
      ],
    },
  ],
};

function buildCompletedStages(passedCount: number, mistakes = 0): DailyStageOutcome[] {
  return DAILY_STAGE_GAMES.map((game, stageIndex) => ({
    stageIndex,
    game,
    difficulty: SAMPLE_BUNDLE.stages[stageIndex]!.difficulty,
    passed: stageIndex < passedCount,
    mistakes: stageIndex === 0 ? mistakes : 0,
    timeMs: 10_000,
  }));
}

describe("DailyScreen", () => {
  beforeEach(() => {
    clearServerSessionHint();
    useDailyAttemptStore.getState().actions.clearDailyAttempt();
    mocks.fetchDailyPuzzle.mockReset();
    mocks.fetchDailyState.mockReset();
    mocks.useRiyadhToday.mockReturnValue("2026-12-09");
    mocks.getRiyadhToday.mockReturnValue("2026-12-09");
    mocks.getNextRiyadhMidnight.mockReturnValue(new Date("2026-12-10T00:00:00+03:00"));
    mocks.fetchDailyPuzzle.mockResolvedValue(SAMPLE_BUNDLE);
    mocks.fetchDailyState.mockResolvedValue({
      platformDay: "2026-12-09",
      result: null,
      draft: null,
      session_token: "tok-1",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("displays the Riyadh midnight rollover prompt without dropping the active board when midnight passes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date("2026-12-09T23:59:50+03:00"));
    mocks.getNextRiyadhMidnight.mockReturnValue(new Date(Date.now() + 2_000));

    renderWithQueryClient(
      <ServerSessionProvider user={null}>
        <DailyScreen />
      </ServerSessionProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    const stageProgressLabel = (_: string, element: Element | null) =>
      element?.tagName === "SPAN" &&
      /المرحلة\s+1\s+من\s+6:\s+الربط اللغوي/.test(element.textContent ?? "");

    expect(screen.getByText(stageProgressLabel)).toBeInTheDocument();
    expect(
      screen.queryByText("نُشِر لغز اليوم الجديد. حدّث الصفحة للانتقال إليه."),
    ).not.toBeInTheDocument();

    await act(async () => {
      mocks.getRiyadhToday.mockReturnValue("2026-12-10");
      await vi.advanceTimersByTimeAsync(3_500);
    });

    expect(
      screen.getByText("نُشِر لغز اليوم الجديد. حدّث الصفحة للانتقال إليه."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تحديث الصفحة" })).toBeInTheDocument();
    expect(screen.getByText(stageProgressLabel)).toBeInTheDocument();
  });

  it.each([
    { passedCount: 6, mistakes: 0, expectedMedal: "وسام الإتقان" },
    { passedCount: 6, mistakes: 2, expectedMedal: "الميدالية الذهبية" },
    { passedCount: 5, mistakes: 1, expectedMedal: "الميدالية الفضية" },
    { passedCount: 3, mistakes: 3, expectedMedal: "الميدالية البرونزية" },
    { passedCount: 2, mistakes: 4, expectedMedal: "أنهيت جولة اليوم" },
  ])(
    "renders tiered medal '$expectedMedal' for $passedCount/6 passed ($mistakes mistakes)",
    async ({ passedCount, mistakes, expectedMedal }) => {
      useDailyAttemptStore.getState().actions.seedDailyAttempt("2026-12-09", {
        status: passedCount === 6 ? "won" : "lost",
        currentStageIndex: 5,
        completedStages: buildCompletedStages(passedCount, mistakes),
        totalMistakes: mistakes,
        timeMs: 60_000,
      });

      renderWithQueryClient(
        <ServerSessionProvider user={null}>
          <DailyScreen />
        </ServerSessionProvider>,
      );

      expect(await screen.findByText(expectedMedal)).toBeInTheDocument();
    },
  );
});
