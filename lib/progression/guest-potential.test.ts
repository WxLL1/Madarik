import { describe, expect, it } from "vitest";

import {
  computeGuestPotentialReward,
  estimatePotentialBlitzRank,
} from "./guest-potential";

describe("computeGuestPotentialReward", () => {
  it("matches server XP formulas and daily challenge bonus for matching weekdays", () => {
    // 2026-12-06 is Sunday -> daily challenge target is sudoku (any solve: +50)
    expect(
      computeGuestPotentialReward({ game: "sudoku", size: 4 }, "2026-12-06"),
    ).toEqual({
      baseXp: 40,
      dailyChallengeBonusXp: 50,
      totalPotentialXp: 90,
    });

    // 2026-12-08 is Tuesday -> matrix minLevel 3 (+50)
    expect(
      computeGuestPotentialReward({ game: "matrix", bestLevel: 5 }, "2026-12-08"),
    ).toEqual({
      baseXp: 50,
      dailyChallengeBonusXp: 50,
      totalPotentialXp: 100,
    });

    // 2026-12-11 is Friday -> speed_blitz minScore 30
    expect(
      computeGuestPotentialReward(
        { game: "speed_blitz", score: 35, maxCombo: 10 },
        "2026-12-11",
      ),
    ).toEqual({
      baseXp: 52,
      dailyChallengeBonusXp: 50,
      totalPotentialXp: 102,
    });

    // 2026-12-08 is Tuesday -> second daily choice is word_connections win (+50), loss earns 0 bonus
    expect(
      computeGuestPotentialReward(
        { game: "word_connections", outcome: "win", mistakes: 1 },
        "2026-12-08",
      ),
    ).toEqual({
      baseXp: 90,
      dailyChallengeBonusXp: 50,
      totalPotentialXp: 140,
    });

    expect(
      computeGuestPotentialReward(
        { game: "word_connections", outcome: "loss", mistakes: 4 },
        "2026-12-08",
      ),
    ).toEqual({
      baseXp: 20,
      dailyChallengeBonusXp: 0,
      totalPotentialXp: 20,
    });

    // Reverse recall at 0 completed levels earns 0 base XP
    expect(
      computeGuestPotentialReward(
        { game: "reverse_recall", levelsCompleted: 0, bestLength: 3 },
        "2026-12-08",
      ),
    ).toEqual({
      baseXp: 0,
      dailyChallengeBonusXp: 0,
      totalPotentialXp: 0,
    });
  });
});

describe("estimatePotentialBlitzRank", () => {
  it("computes the provisional Top 20 rank from live leaderboard scores", () => {
    const entries = [{ value: 40 }, { value: 30 }, { value: 20 }];
    expect(estimatePotentialBlitzRank(45, entries)).toBe(1);
    expect(estimatePotentialBlitzRank(30, entries)).toBe(2);
    expect(estimatePotentialBlitzRank(15, entries)).toBe(4);
    expect(estimatePotentialBlitzRank(0, entries)).toBeNull();

    const fullBoard = Array.from({ length: 20 }, (_, i) => ({ value: 50 - i }));
    expect(estimatePotentialBlitzRank(10, fullBoard)).toBeNull();
    expect(estimatePotentialBlitzRank(31, fullBoard)).toBe(20);
  });
});
