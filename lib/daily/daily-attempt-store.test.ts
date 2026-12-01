import { beforeEach, describe, expect, it } from "vitest";

import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import {
  createInitialDailyAttemptState,
  emptyDailyRecord,
  selectDailyAttempt,
  useDailyAttemptStore,
} from "./daily-attempt-store";

const DATE = "2026-12-01";
const OTHER_DATE = "2026-12-02";
const PLAN = buildDailyStagePlan(DATE);

describe("daily attempt store (in-memory 6-stage attempt)", () => {
  beforeEach(() => {
    useDailyAttemptStore.setState(createInitialDailyAttemptState());
  });

  it("seeds once per day and ignores same-day reseeding", () => {
    const store = useDailyAttemptStore;

    store.getState().actions.seedDailyAttempt(DATE, emptyDailyRecord());
    store.getState().actions.seedDailyAttempt(DATE, {
      ...emptyDailyRecord(),
      currentStageIndex: 3,
      totalMistakes: 5,
    });

    expect(selectDailyAttempt(store.getState(), DATE)).toEqual(emptyDailyRecord());
  });

  it("records completed stages sequentially and finishes after stage 6", () => {
    const store = useDailyAttemptStore;
    store.getState().actions.seedDailyAttempt(DATE, emptyDailyRecord());

    for (let index = 0; index < 5; index += 1) {
      const slot = PLAN[index]!;
      store.getState().actions.recordStageOutcome(DATE, {
        stageIndex: slot.stageIndex,
        game: slot.game,
        difficulty: slot.difficulty,
        passed: index !== 2,
        mistakes: index === 2 ? 2 : 0,
        timeMs: 10_000,
      });

      const current = selectDailyAttempt(store.getState(), DATE)!;
      expect(current.status).toBe("in_progress");
      expect(current.currentStageIndex).toBe(index + 1);
    }

    const lastSlot = PLAN[5]!;
    store.getState().actions.recordStageOutcome(DATE, {
      stageIndex: lastSlot.stageIndex,
      game: lastSlot.game,
      difficulty: lastSlot.difficulty,
      passed: true,
      mistakes: 1,
      timeMs: 15_000,
    });

    const finished = selectDailyAttempt(store.getState(), DATE)!;
    expect(finished.status).toBe("lost");
    expect(finished.completedStages).toHaveLength(6);
    expect(finished.totalMistakes).toBe(3);
    expect(finished.timeMs).toBe(65_000);
    expect(selectDailyAttempt(store.getState(), OTHER_DATE)).toBeUndefined();
  });
});
