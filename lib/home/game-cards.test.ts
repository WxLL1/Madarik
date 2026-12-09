import { describe, expect, it } from "vitest";

import { buildMeResponse, type MeResponse } from "@/lib/api/me";
import {
  BRAIN_CHALLENGE_CARDS,
  DAILY_PUZZLE_HOME_CARD,
  formatHomeGameCardProgress,
  HOME_GAME_CARDS,
  SPEED_BLITZ_HOME_CARD,
} from "@/lib/home/game-cards";

const sampleMe: MeResponse = buildMeResponse({
  today: "2026-12-01",
  profile: { display_name: "طارق", timezone: "Asia/Riyadh" },
  stats: {
    total_xp: 540,
    xp_today: 120,
    xp_day: "2026-12-01",
    current_streak: 4,
    best_streak: 6,
    streak_last_day: "2026-12-01",
  },
  progress: [
    {
      game: "daily_puzzle",
      plays: 3,
      solves: 2,
      best_level: 0,
      best_score: 5,
      best_length: 0,
      unlocked: {},
    },
    {
      game: "word_connections",
      plays: 7,
      solves: 6,
      best_level: 0,
      best_score: 0,
      best_length: 0,
      unlocked: {},
    },
    {
      game: "matrix",
      plays: 5,
      solves: 0,
      best_level: 6,
      best_score: 0,
      best_length: 0,
      unlocked: {},
    },
    {
      game: "sudoku",
      plays: 4,
      solves: 4,
      best_level: 0,
      best_score: 0,
      best_length: 0,
      unlocked: {},
    },
    {
      game: "logic_grid",
      plays: 2,
      solves: 2,
      best_level: 0,
      best_score: 0,
      best_length: 0,
      unlocked: {},
    },
    {
      game: "n_back",
      plays: 4,
      solves: 0,
      best_level: 0,
      best_score: 88,
      best_length: 0,
      unlocked: { level: 2 },
    },
    {
      game: "reverse_recall",
      plays: 3,
      solves: 0,
      best_level: 0,
      best_score: 0,
      best_length: 6,
      unlocked: {},
    },
    {
      game: "speed_blitz",
      plays: 2,
      solves: 0,
      best_level: 0,
      best_score: 64,
      best_length: 0,
      unlocked: {},
    },
  ],
  achievementCatalog: [],
  unlockedAchievements: [],
  challengeCompleted: false,
});

describe("Home game cards catalog", () => {
  it("opens Brain Challenges with standalone الربط اللغوي at /word-connections", () => {
    expect(BRAIN_CHALLENGE_CARDS).toHaveLength(7);
    expect(BRAIN_CHALLENGE_CARDS.map((card) => card.key)).toEqual([
      "word_connections",
      "matrix",
      "sudoku",
      "logic_grid",
      "n_back",
      "reverse_recall",
      "roots",
    ]);
    expect(BRAIN_CHALLENGE_CARDS[0]?.title).toBe("الربط اللغوي");
    expect(BRAIN_CHALLENGE_CARDS[0]?.href).toBe("/word-connections");
  });

  it("keeps Speed Blitz spotlight and Daily Puzzle card definitions separate", () => {
    expect(SPEED_BLITZ_HOME_CARD.key).toBe("speed_blitz");
    expect(SPEED_BLITZ_HOME_CARD.badgeNumber).toBe("90");
    expect(DAILY_PUZZLE_HOME_CARD.key).toBe("daily_puzzle");
    expect(DAILY_PUZZLE_HOME_CARD.href).toBe("/daily");
    expect(HOME_GAME_CARDS).toHaveLength(8);
  });
});

describe("formatHomeGameCardProgress", () => {
  it("formats signed-in server progress for daily_puzzle, word_connections, and other games", () => {
    expect(formatHomeGameCardProgress("daily_puzzle", sampleMe)).toEqual({
      prefix: "أفضل نتيجة يومية:",
      numberText: "5/6",
      suffix: "مراحل",
    });
    expect(formatHomeGameCardProgress("word_connections", sampleMe)).toEqual({
      prefix: "الألغاز المحلولة:",
      numberText: "6",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("matrix", sampleMe)).toEqual({
      prefix: "أفضل مستوى:",
      numberText: "6",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("speed_blitz", sampleMe)).toEqual({
      prefix: "أفضل نتيجة شخصية:",
      numberText: "64",
      suffix: "نقطة",
    });
  });

  it("returns null for guests", () => {
    expect(formatHomeGameCardProgress("word_connections", undefined)).toBeNull();
    expect(formatHomeGameCardProgress("daily_puzzle", undefined)).toBeNull();
  });
});
