import { describe, expect, it } from "vitest";

import {
  ACHIEVEMENT_DEFAULTS,
  ACHIEVEMENT_KEYS,
  evaluateNewAchievements,
  resolveAchievementTitle,
  type AchievementFacts,
} from "./achievements";

describe("ACHIEVEMENT_KEYS", () => {
  it("matches the E5.2 expanded 20-item achievement catalog", () => {
    expect(ACHIEVEMENT_KEYS).toEqual([
      "first_result",
      "streak_3",
      "streak_7",
      "streak_14",
      "streak_30",
      "matrix_level_5",
      "matrix_level_10",
      "daily_perfect",
      "daily_complete_5",
      "word_first_solve",
      "word_solves_10",
      "word_flawless",
      "sudoku_6x6",
      "sudoku_9x9",
      "logic_first_4cat",
      "reverse_length_6",
      "reverse_length_9",
      "blitz_weekly_participant",
      "blitz_combo_10",
      "nback_3back_80",
    ]);
  });
});

describe("evaluateNewAchievements", () => {
  it("unlocks البداية on the first recorded result only", () => {
    expect(evaluateNewAchievements({ hasAnyResult: true }, [])).toEqual([
      "first_result",
    ]);
    expect(evaluateNewAchievements({}, [])).toEqual([]);
    expect(evaluateNewAchievements({ hasAnyResult: true }, ["first_result"])).toEqual(
      [],
    );
  });

  it("unlocks the streak achievements at 3, 7, 14, and 30 days", () => {
    expect(evaluateNewAchievements({ streakDays: 2 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ streakDays: 3 }, [])).toEqual(["streak_3"]);
    expect(evaluateNewAchievements({ streakDays: 7 }, [])).toEqual([
      "streak_3",
      "streak_7",
    ]);
    expect(evaluateNewAchievements({ streakDays: 14 }, [])).toEqual([
      "streak_3",
      "streak_7",
      "streak_14",
    ]);
    expect(evaluateNewAchievements({ streakDays: 30 }, [])).toEqual([
      "streak_3",
      "streak_7",
      "streak_14",
      "streak_30",
    ]);
  });

  it("unlocks matrix achievements at levels 5 and 10", () => {
    expect(evaluateNewAchievements({ matrixBestLevel: 4 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ matrixBestLevel: 5 }, [])).toEqual([
      "matrix_level_5",
    ]);
    expect(evaluateNewAchievements({ matrixBestLevel: 10 }, [])).toEqual([
      "matrix_level_5",
      "matrix_level_10",
    ]);
  });

  it("unlocks daily_perfect and daily_complete_5 at their thresholds", () => {
    expect(evaluateNewAchievements({ dailyPuzzlePerfect: true }, [])).toEqual([
      "daily_perfect",
    ]);
    expect(evaluateNewAchievements({ dailyPuzzlePerfect: false }, [])).toEqual([]);
    expect(evaluateNewAchievements({ dailyMistakes: 0 }, [])).toEqual([
      "daily_perfect",
    ]);
    expect(evaluateNewAchievements({ dailyMistakes: 2 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ dailyPlaysCount: 4 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ dailyPlaysCount: 5 }, [])).toEqual([
      "daily_complete_5",
    ]);
    expect(evaluateNewAchievements({}, [])).toEqual([]);
  });

  it("unlocks word_connections solve and flawless milestones", () => {
    expect(evaluateNewAchievements({ wordConnectionsSolves: 1 }, [])).toEqual([
      "word_first_solve",
    ]);
    expect(
      evaluateNewAchievements(
        { wordConnectionsSolves: 10, wordConnectionsFlawless: true },
        ["word_first_solve"],
      ),
    ).toEqual(["word_solves_10", "word_flawless"]);
  });

  it("unlocks reverse_recall length 6 and 9 milestones", () => {
    expect(evaluateNewAchievements({ reverseBestLength: 5 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ reverseBestLength: 6 }, [])).toEqual([
      "reverse_length_6",
    ]);
    expect(evaluateNewAchievements({ reverseBestLength: 9 }, [])).toEqual([
      "reverse_length_6",
      "reverse_length_9",
    ]);
  });

  it("unlocks blitz_weekly_participant and blitz_combo_10", () => {
    expect(evaluateNewAchievements({ blitzWeeklyPlayed: true }, [])).toEqual([
      "blitz_weekly_participant",
    ]);
    expect(evaluateNewAchievements({ blitzMaxCombo: 9 }, [])).toEqual([]);
    expect(
      evaluateNewAchievements({ blitzWeeklyPlayed: true, blitzMaxCombo: 10 }, [
        "blitz_weekly_participant",
      ]),
    ).toEqual(["blitz_combo_10"]);
  });

  it("unlocks both sudoku achievements through the 9×9 chain", () => {
    expect(evaluateNewAchievements({ sudokuSolvedSize: 4 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ sudokuSolvedSize: 6 }, [])).toEqual([
      "sudoku_6x6",
    ]);
    expect(evaluateNewAchievements({ sudokuSolvedSize: 9 }, [])).toEqual([
      "sudoku_6x6",
      "sudoku_9x9",
    ]);
  });

  it("unlocks منطقي بارع on the first 4-category solve", () => {
    expect(evaluateNewAchievements({ logicCategoryCount: 3 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ logicCategoryCount: 4 }, [])).toEqual([
      "logic_first_4cat",
    ]);
  });

  it("unlocks كومبو 10 at a max combo of exactly 10", () => {
    expect(evaluateNewAchievements({ blitzMaxCombo: 9 }, [])).toEqual([]);
    expect(evaluateNewAchievements({ blitzMaxCombo: 10 }, [])).toEqual([
      "blitz_combo_10",
    ]);
  });

  it("unlocks ثلاثي الأبعاد only for an 80%+ 3-Back session", () => {
    expect(
      evaluateNewAchievements({ nBackSession: { level: 3, accuracy: 80 } }, []),
    ).toEqual(["nback_3back_80"]);
    expect(
      evaluateNewAchievements({ nBackSession: { level: 3, accuracy: 79.17 } }, []),
    ).toEqual([]);
    expect(
      evaluateNewAchievements({ nBackSession: { level: 2, accuracy: 100 } }, []),
    ).toEqual([]);
  });

  it("filters already-unlocked keys and keeps the catalog order", () => {
    const facts: AchievementFacts = { streakDays: 7, hasAnyResult: true };
    const unlocked = ["streak_3", "first_result"];

    expect(evaluateNewAchievements(facts, unlocked)).toEqual(["streak_7"]);
  });

  it("grants several new achievements in one pass for a fresh account", () => {
    const facts: AchievementFacts = {
      hasAnyResult: true,
      streakDays: 30,
      blitzMaxCombo: 12,
    };

    expect(evaluateNewAchievements(facts, [])).toEqual([
      "first_result",
      "streak_3",
      "streak_7",
      "streak_14",
      "streak_30",
      "blitz_combo_10",
    ]);
  });

  it("returns nothing when everything is already unlocked", () => {
    const facts: AchievementFacts = { hasAnyResult: true, streakDays: 30 };

    expect(evaluateNewAchievements(facts, [...ACHIEVEMENT_KEYS])).toEqual([]);
  });

  it("rejects an unknown key in the unlocked list instead of ignoring it", () => {
    expect(() => evaluateNewAchievements({}, ["not_a_achievement"])).toThrow(
      RangeError,
    );
  });

  it("rejects out-of-range facts", () => {
    expect(() => evaluateNewAchievements({ streakDays: -1 }, [])).toThrow(RangeError);
    expect(() =>
      evaluateNewAchievements({ nBackSession: { level: 3, accuracy: 120 } }, []),
    ).toThrow(RangeError);
    expect(() => evaluateNewAchievements({ dailyMistakes: -2 }, [])).toThrow(
      RangeError,
    );
  });
});

describe("ACHIEVEMENT_DEFAULTS & resolveAchievementTitle", () => {
  it("provides an Arabic title and description for every pinned achievement key", () => {
    for (const key of ACHIEVEMENT_KEYS) {
      expect(ACHIEVEMENT_DEFAULTS[key].title.trim().length).toBeGreaterThan(0);
      expect(ACHIEVEMENT_DEFAULTS[key].description.trim().length).toBeGreaterThan(0);
    }
  });

  it("prefers the server catalog title, falls back to defaults, then a neutral Arabic label", () => {
    expect(
      resolveAchievementTitle("first_result", [
        { key: "first_result", title: "عنوان من الخادم" },
      ]),
    ).toBe("عنوان من الخادم");
    expect(resolveAchievementTitle("daily_perfect")).toBe("حلّي متكامل");
    expect(resolveAchievementTitle("nback_3back_80")).toBe("ثلاثي الأبعاد");
    expect(resolveAchievementTitle("unknown_future_key")).toBe("إنجاز جديد");
  });
});
