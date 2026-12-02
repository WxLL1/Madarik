"use client";

import { create } from "zustand";

import { DAILY_STAGE_COUNT } from "@/lib/game/daily-constants";
import type { DailyStageOutcome } from "@/lib/game/daily-bundle";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { DailyRecord } from "./daily-record";

export interface DailyAttemptState {
  readonly puzzleDate: CivilDate | null;
  readonly record: DailyRecord | null;
  readonly actions: {
    readonly seedDailyAttempt: (puzzleDate: CivilDate, record: DailyRecord) => void;
    readonly recordStageOutcome: (
      puzzleDate: CivilDate,
      stageOutcome: DailyStageOutcome,
    ) => void;
    readonly clearDailyAttempt: () => void;
  };
}

export function emptyDailyRecord(): DailyRecord {
  return {
    status: "in_progress",
    currentStageIndex: 0,
    completedStages: [],
    totalMistakes: 0,
    timeMs: 0,
  };
}

export function createInitialDailyAttemptState(): Pick<
  DailyAttemptState,
  "puzzleDate" | "record"
> {
  return {
    puzzleDate: null,
    record: null,
  };
}

export const selectDailyAttempt = (
  state: DailyAttemptState,
  puzzleDate: CivilDate | null,
): DailyRecord | undefined =>
  puzzleDate !== null && state.puzzleDate === puzzleDate && state.record !== null
    ? state.record
    : undefined;

/**
 * In-memory attempt store for the active Riyadh day (never written to
 * localStorage). Signed-in users sync drafts stage by stage to `/api/games/daily/draft`.
 */
export const useDailyAttemptStore = create<DailyAttemptState>((set) => ({
  puzzleDate: null,
  record: null,
  actions: {
    seedDailyAttempt: (puzzleDate, record) =>
      set((state) => {
        if (state.puzzleDate === puzzleDate && state.record !== null) {
          return state;
        }
        return { puzzleDate, record };
      }),
    recordStageOutcome: (puzzleDate, stageOutcome) =>
      set((state) => {
        const base =
          state.puzzleDate === puzzleDate && state.record !== null
            ? state.record
            : emptyDailyRecord();

        if (base.status !== "in_progress") {
          return state;
        }

        const nextStages = [
          ...base.completedStages.filter(
            (existing) => existing.stageIndex !== stageOutcome.stageIndex,
          ),
          stageOutcome,
        ].sort((left, right) => left.stageIndex - right.stageIndex);

        const totalMistakes = nextStages.reduce(
          (sum, stage) => sum + stage.mistakes,
          0,
        );
        const timeMs = nextStages.reduce((sum, stage) => sum + stage.timeMs, 0);

        if (nextStages.length >= DAILY_STAGE_COUNT) {
          const stagesPassed = nextStages.filter((stage) => stage.passed).length;
          return {
            puzzleDate,
            record: {
              status: stagesPassed === DAILY_STAGE_COUNT ? "won" : "lost",
              currentStageIndex: DAILY_STAGE_COUNT - 1,
              completedStages: nextStages.slice(0, DAILY_STAGE_COUNT),
              totalMistakes,
              timeMs,
            },
          };
        }

        return {
          puzzleDate,
          record: {
            status: "in_progress",
            currentStageIndex: nextStages.length,
            completedStages: nextStages,
            totalMistakes,
            timeMs,
          },
        };
      }),
    clearDailyAttempt: () => set({ puzzleDate: null, record: null }),
  },
}));
