import { describe, expect, it } from "vitest";

import {
  applyDailyXpCap,
  blitzRunXp,
  dailyPuzzleXp,
  DAILY_CHALLENGE_XP,
  DAILY_LOSS_XP,
  DAILY_XP_CAP,
  logicSolveXp,
  matrixRunXp,
  nBackSessionXp,
  reverseRecallSessionXp,
  rootsSessionXp,
  SUDOKU_SOLVE_XP,
  wordConnectionsWinXp,
  WORD_CONNECTIONS_LOSS_XP,
} from "./xp";

describe("dailyPuzzleXp", () => {
  it.each([
    [0, 20],
    [1, 45],
    [3, 95],
    [5, 145],
    [6, 200],
  ])("awards 20 + 25×%i (+30 full completion) = %i XP", (stagesPassed, expected) => {
    expect(dailyPuzzleXp(stagesPassed)).toBe(expected);
  });

  it.each([-1, 7, 1.5, Number.NaN])("rejects invalid stagesPassed %s", (stages) => {
    expect(() => dailyPuzzleXp(stages)).toThrow(RangeError);
  });
});

describe("wordConnectionsWinXp", () => {
  it.each([
    [0, 100],
    [1, 90],
    [2, 80],
    [4, 60],
    [6, 40],
    [10, 40],
  ])("awards %i XP for %i mistakes (floor 40)", (mistakes, expected) => {
    expect(wordConnectionsWinXp(mistakes)).toBe(expected);
  });

  it("pins the loss XP at 20", () => {
    expect(WORD_CONNECTIONS_LOSS_XP).toBe(20);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid mistakes %s",
    (mistakes) => {
      expect(() => wordConnectionsWinXp(mistakes)).toThrow(RangeError);
    },
  );
});

describe("matrixRunXp", () => {
  it.each([
    [1, 10],
    [5, 50],
    [34, 340],
  ])("awards 10 XP per best level (%i → %i)", (bestLevel, expected) => {
    expect(matrixRunXp(bestLevel)).toBe(expected);
  });

  it.each([0, -1, 2.5, Number.NaN])("rejects invalid best level %s", (bestLevel) => {
    expect(() => matrixRunXp(bestLevel)).toThrow(RangeError);
  });
});

describe("sudoku and logic XP", () => {
  it("awards the fixed per-size sudoku XP (PRD §5.7)", () => {
    expect(SUDOKU_SOLVE_XP[4]).toBe(40);
    expect(SUDOKU_SOLVE_XP[6]).toBe(80);
    expect(SUDOKU_SOLVE_XP[9]).toBe(150);
  });

  it("awards the per-puzzle logic xp_reward", () => {
    expect(logicSolveXp(50)).toBe(50);
    expect(logicSolveXp(90)).toBe(90);
  });

  it.each([0, -5, 2.5, Number.NaN])(
    "rejects invalid logic xp_reward %s",
    (xpReward) => {
      expect(() => logicSolveXp(xpReward)).toThrow(RangeError);
    },
  );
});

describe("nBackSessionXp", () => {
  it("awards the completion bonus alone for zero correct responses", () => {
    expect(nBackSessionXp(0)).toBe(25);
  });

  it.each([
    [10, 75],
    [20, 125],
    [24, 145],
  ])("awards 5 XP per correct response (%i → %i)", (correct, expected) => {
    expect(nBackSessionXp(correct)).toBe(expected);
  });

  it("awards 0 XP when fewer than 10 decisions were recorded", () => {
    expect(nBackSessionXp(0, 9)).toBe(0);
    expect(nBackSessionXp(9, 9)).toBe(0);
    expect(nBackSessionXp(0, 10)).toBe(25);
  });

  it("caps the response XP at 150 while keeping the bonus (max 175)", () => {
    expect(nBackSessionXp(30)).toBe(175);
    expect(nBackSessionXp(1000)).toBe(175);
  });

  it.each([-1, 0.5, Number.NaN])("rejects invalid correct responses %s", (correct) => {
    expect(() => nBackSessionXp(correct)).toThrow(RangeError);
  });
});

describe("reverseRecallSessionXp", () => {
  it.each([
    [0, 0],
    [1, 60],
    [3, 80],
    [7, 120],
  ])(
    "awards 10 XP per completed level plus the bonus once >= 1 level finishes (%i → %i)",
    (levels, expected) => {
      expect(reverseRecallSessionXp(levels)).toBe(expected);
    },
  );

  it.each([-1, 2.5, Number.NaN])("rejects invalid levels completed %s", (levels) => {
    expect(() => reverseRecallSessionXp(levels)).toThrow(RangeError);
  });
});

describe("blitzRunXp", () => {
  it("awards nothing for a scoreless run", () => {
    expect(blitzRunXp(0, 0)).toBe(0);
    expect(blitzRunXp(0, 5)).toBe(0);
  });

  it.each([
    [100, 5, 48],
    [95, 0, 47],
    [105, 0, 50],
    [30, 3, 25],
    [2, 1, 16],
  ])("awards 15 + round(score/3) (%i, combo %i → %i)", (score, maxCombo, expected) => {
    expect(blitzRunXp(score, maxCombo)).toBe(expected);
  });

  it("adds the +25 bonus exactly when the max combo reaches 10", () => {
    expect(blitzRunXp(100, 9)).toBe(48);
    expect(blitzRunXp(100, 10)).toBe(73);
    expect(blitzRunXp(100, 24)).toBe(73);
  });

  it.each([
    [-1, 0],
    [0, -1],
    [10.5, 0],
    [Number.NaN, 0],
  ])("rejects invalid score/max combo %s", (score, maxCombo) => {
    expect(() => blitzRunXp(score, maxCombo)).toThrow(RangeError);
  });
});

describe("fixed XP constants", () => {
  it("pins the daily loss, challenge, and cap values (PRD §5.7)", () => {
    expect(DAILY_LOSS_XP).toBe(20);
    expect(DAILY_CHALLENGE_XP).toBe(50);
    expect(DAILY_XP_CAP).toBe(1_000);
  });
});

describe("applyDailyXpCap", () => {
  it("awards everything below the cap", () => {
    expect(applyDailyXpCap(100, 0)).toBe(100);
    expect(applyDailyXpCap(150, 850)).toBe(150);
  });

  it("lands exactly on the cap", () => {
    expect(applyDailyXpCap(150, 850)).toBe(150);
    expect(applyDailyXpCap(40, 960)).toBe(40);
  });

  it("partially awards an event that overflows the cap", () => {
    expect(applyDailyXpCap(150, 900)).toBe(100);
    expect(applyDailyXpCap(80, 950)).toBe(50);
  });

  it("awards nothing once the day's cap is spent", () => {
    expect(applyDailyXpCap(150, 1000)).toBe(0);
    expect(applyDailyXpCap(150, 1200)).toBe(0);
    expect(applyDailyXpCap(0, 0)).toBe(0);
  });

  it.each([
    [-1, 0],
    [0, -1],
    [1.5, 0],
    [Number.NaN, 0],
  ])("rejects invalid requested/today XP pairs (%s, %s)", (requested, awarded) => {
    expect(() => applyDailyXpCap(requested, awarded)).toThrow(RangeError);
  });
});

describe("rootsSessionXp", () => {
  it("awards 100 - 10 * mistakes (min 70) on win and 20 + 15 * stagesPassed on loss", () => {
    expect(rootsSessionXp("win", 3, 0)).toBe(100);
    expect(rootsSessionXp("win", 3, 2)).toBe(80);
    expect(rootsSessionXp("win", 3, 3)).toBe(70);
    expect(rootsSessionXp("loss", 0, 3)).toBe(20);
    expect(rootsSessionXp("loss", 1, 3)).toBe(35);
    expect(rootsSessionXp("loss", 2, 3)).toBe(50);
  });
});
