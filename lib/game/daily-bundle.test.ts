import { describe, expect, it } from "vitest";

import {
  buildDailyStagePlan,
  createSeededRandom,
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAMES,
  isValidDailyBundleDraft,
  isValidDailyBundleFinish,
  resolveDailyMedal,
  stripDailyStageProofs,
  type DailyStageOutcome,
} from "./daily-bundle";

describe("createSeededRandom", () => {
  it("produces identical sequences for identical seeds and values in [0, 1)", () => {
    const first = createSeededRandom("2026-12-01");
    const second = createSeededRandom("2026-12-01");
    const third = createSeededRandom("2026-12-02");

    const seqA = Array.from({ length: 12 }, () => first());
    const seqB = Array.from({ length: 12 }, () => second());
    const seqC = Array.from({ length: 12 }, () => third());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("buildDailyStagePlan", () => {
  it("includes every one of the 6 games once with balanced alternating difficulties", () => {
    const plan = buildDailyStagePlan("2026-12-01");

    expect(plan).toHaveLength(DAILY_STAGE_COUNT);
    expect(plan.map((slot) => slot.stageIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(plan.map((slot) => slot.game))).toEqual(new Set(DAILY_STAGE_GAMES));

    const counts = { easy: 0, medium: 0, hard: 0 };
    for (const slot of plan) {
      counts[slot.difficulty] += 1;
    }
    expect(counts).toEqual({ easy: 2, medium: 2, hard: 2 });

    for (let index = 1; index < plan.length; index += 1) {
      expect(plan[index]!.difficulty).not.toBe(plan[index - 1]!.difficulty);
    }
  });

  it("is deterministic per Riyadh day and rotates game order across days", () => {
    expect(buildDailyStagePlan("2026-12-01")).toEqual(
      buildDailyStagePlan("2026-12-01"),
    );

    const differentOrders = new Set(
      ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map(
        (day) =>
          buildDailyStagePlan(day)
            .map((slot) => slot.game)
            .join(","),
      ),
    );
    expect(differentOrders.size).toBeGreaterThan(2);
  });

  it("rejects invalid civil dates", () => {
    expect(() => buildDailyStagePlan("2026-02-29")).toThrow(RangeError);
  });
});

describe("draft and finish bundle validation", () => {
  const date = "2026-12-01";
  const plan = buildDailyStagePlan(date);

  it("validates matching sequential drafts", () => {
    const completed = plan.slice(0, 2).map((slot) => ({
      stageIndex: slot.stageIndex,
      game: slot.game,
      difficulty: slot.difficulty,
      passed: true,
      mistakes: 0,
      timeMs: 12_000,
    }));

    expect(
      isValidDailyBundleDraft(
        { currentStageIndex: 2, completedStages: completed },
        date,
      ),
    ).toBe(true);
    expect(
      isValidDailyBundleDraft(
        { currentStageIndex: 3, completedStages: completed },
        date,
      ),
    ).toBe(false);
  });

  it("validates complete 6-stage finishes and strips solution proofs cleanly", () => {
    const rawStages: DailyStageOutcome[] = plan.map((slot, index) => ({
      stageIndex: slot.stageIndex,
      game: slot.game,
      difficulty: slot.difficulty,
      passed: index !== 3,
      mistakes: index === 3 ? 2 : 0,
      timeMs: 15_000,
      ...(slot.game === "sudoku"
        ? {
            sudokuSolution: [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1],
          }
        : {}),
    }));

    const stripped = stripDailyStageProofs(rawStages);
    for (const stage of stripped) {
      expect("sudokuSolution" in stage).toBe(false);
      expect("logicSolution" in stage).toBe(false);
    }

    expect(
      isValidDailyBundleFinish(
        {
          outcome: "loss",
          stagesPassed: 5,
          totalMistakes: 2,
          stages: stripped,
        },
        date,
      ),
    ).toBe(true);

    expect(
      isValidDailyBundleFinish(
        {
          outcome: "win",
          stagesPassed: 5,
          totalMistakes: 2,
          stages: stripped,
        },
        date,
      ),
    ).toBe(false);
  });
});

describe("resolveDailyMedal", () => {
  it("resolves tiered medals across 0..6 passed stages and mistakes", () => {
    expect(resolveDailyMedal(6, 0).tier).toBe("flawless");
    expect(resolveDailyMedal(6, 1).tier).toBe("gold");
    expect(resolveDailyMedal(5, 0).tier).toBe("silver");
    expect(resolveDailyMedal(4, 2).tier).toBe("bronze");
    expect(resolveDailyMedal(3, 5).tier).toBe("bronze");
    expect(resolveDailyMedal(2, 4).tier).toBe("none");
    expect(resolveDailyMedal(0, 0).tier).toBe("none");
  });

  it("rejects out-of-range stage or mistake counts", () => {
    expect(() => resolveDailyMedal(-1, 0)).toThrow(RangeError);
    expect(() => resolveDailyMedal(7, 0)).toThrow(RangeError);
    expect(() => resolveDailyMedal(6, -1)).toThrow(RangeError);
  });
});
