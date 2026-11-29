import { describe, expect, it } from "vitest";

import {
  applyBlitzAnswer,
  BLITZ_CLOSE_GRACE_MS,
  BLITZ_MAX_RUNS_PER_DAY,
  BLITZ_POINTS_BY_TIER,
  BLITZ_RUN_DURATION_MS,
  EMPTY_BLITZ_RUN,
  getBlitzTierForCombo,
  resolveBlitzWeekStart,
} from "./speed-blitz";

describe("blitz constants", () => {
  it("pins the 90-second run, 5-second close grace, and 12-run daily cap", () => {
    expect(BLITZ_RUN_DURATION_MS).toBe(90_000);
    expect(BLITZ_CLOSE_GRACE_MS).toBe(5_000);
    expect(BLITZ_MAX_RUNS_PER_DAY).toBe(12);
  });

  it("pins the per-tier points of PRD §5.16", () => {
    expect(BLITZ_POINTS_BY_TIER).toEqual({ 1: 2, 2: 3, 3: 5 });
  });
});

describe("getBlitzTierForCombo", () => {
  it.each([
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 2],
    [6, 3],
    [20, 3],
  ])("maps a live combo of %i to tier %i", (combo, tier) => {
    expect(getBlitzTierForCombo(combo)).toBe(tier);
  });

  it("returns to tier 1 after a miss resets the combo", () => {
    expect(getBlitzTierForCombo(0)).toBe(1);
  });

  it.each([-1, 1.5, Number.NaN])("rejects an invalid combo %s", (combo) => {
    expect(() => getBlitzTierForCombo(combo)).toThrow(RangeError);
  });
});

describe("applyBlitzAnswer", () => {
  it("scores the tier's points for a correct answer", () => {
    expect(applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 1).score).toBe(2);
    expect(applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 2).score).toBe(3);
    expect(applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 3).score).toBe(5);
  });

  it("tracks the combo and max combo", () => {
    const state = applyBlitzAnswer(applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 1), true, 1);

    expect(state).toEqual({
      score: 4,
      combo: 2,
      maxCombo: 2,
      correct: 2,
      wrong: 0,
    });
  });

  it("adds the +1 combo bonus only after the 3rd consecutive correct answer", () => {
    let state = EMPTY_BLITZ_RUN;
    for (let i = 0; i < 3; i += 1) {
      state = applyBlitzAnswer(state, true, 1);
    }
    expect(state.score).toBe(6);
    expect(state.combo).toBe(3);

    // 4th, 5th, 6th consecutive correct answers: tier points + 1 each.
    state = applyBlitzAnswer(state, true, 1);
    expect(state.score).toBe(9);
    expect(state.combo).toBe(4);

    state = applyBlitzAnswer(state, true, 2);
    expect(state.score).toBe(13);
    expect(state.combo).toBe(5);

    state = applyBlitzAnswer(state, true, 3);
    expect(state.score).toBe(19);
    expect(state.combo).toBe(6);
  });

  it("resets the combo on a wrong answer without touching the score", () => {
    const state = applyBlitzAnswer(applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 3), true, 3);
    const afterMiss = applyBlitzAnswer(state, false, 1);

    expect(afterMiss).toEqual({
      score: state.score,
      combo: 0,
      maxCombo: state.maxCombo,
      correct: state.correct,
      wrong: 1,
    });
  });

  it("preserves the max combo across misses", () => {
    let state = EMPTY_BLITZ_RUN;
    for (let i = 0; i < 6; i += 1) {
      state = applyBlitzAnswer(state, true, 1);
    }
    expect(state.maxCombo).toBe(6);

    state = applyBlitzAnswer(state, false, 1);
    expect(state.combo).toBe(0);
    expect(state.maxCombo).toBe(6);

    state = applyBlitzAnswer(state, true, 1);
    expect(state.combo).toBe(1);
    expect(state.maxCombo).toBe(6);
  });

  it("never mutates the input state", () => {
    const state = applyBlitzAnswer(EMPTY_BLITZ_RUN, true, 2);
    const snapshot = { ...state };

    applyBlitzAnswer(state, true, 3);
    applyBlitzAnswer(state, false, 1);

    expect(state).toEqual(snapshot);
  });

  it.each([0, 4, 1.5, Number.NaN])("rejects an invalid tier %s", (tier) => {
    expect(() => applyBlitzAnswer(EMPTY_BLITZ_RUN, true, tier as 1)).toThrow(
      RangeError,
    );
  });

  it("rejects a state whose combo exceeds its max combo", () => {
    const broken = { ...EMPTY_BLITZ_RUN, combo: 5, maxCombo: 2 };

    expect(() => applyBlitzAnswer(broken, true, 1)).toThrow(RangeError);
    expect(() => applyBlitzAnswer(broken, false, 1)).toThrow(RangeError);
  });

  it("rejects negative or fractional state counters", () => {
    expect(() => applyBlitzAnswer({ ...EMPTY_BLITZ_RUN, score: -1 }, true, 1)).toThrow(
      RangeError,
    );
    expect(() => applyBlitzAnswer({ ...EMPTY_BLITZ_RUN, wrong: -1 }, true, 1)).toThrow(
      RangeError,
    );
    expect(() =>
      applyBlitzAnswer({ ...EMPTY_BLITZ_RUN, correct: 0.5 }, true, 1),
    ).toThrow(RangeError);
  });
});

describe("resolveBlitzWeekStart", () => {
  it.each([
    ["2026-11-22", "2026-11-22"],
    ["2026-11-23", "2026-11-22"],
    ["2026-11-27", "2026-11-22"],
    ["2026-11-28", "2026-11-22"],
    ["2026-11-29", "2026-11-29"],
  ])(
    "resolves %s to the week starting Sunday %s (Sunday 00:00 → Saturday 24:00)",
    (date, weekStart) => {
      expect(resolveBlitzWeekStart(date)).toBe(weekStart);
    },
  );

  it("keeps Saturday inside the week that closes at Saturday 24:00", () => {
    expect(resolveBlitzWeekStart("2026-11-28")).toBe("2026-11-22");
  });

  it("starts a new week on Riyadh Sunday", () => {
    expect(resolveBlitzWeekStart("2026-11-29")).toBe("2026-11-29");
  });

  it("crosses the year boundary back into the prior December", () => {
    expect(resolveBlitzWeekStart("2027-01-01")).toBe("2026-12-27");
  });

  it.each(["", "2026-2-01", "2026-02-29"])("rejects invalid civil date %s", (date) => {
    expect(() => resolveBlitzWeekStart(date)).toThrow(RangeError);
  });
});
