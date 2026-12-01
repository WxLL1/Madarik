import { describe, expect, it } from "vitest";

import { leaderboardCategories, leaderboardGameSchema } from "@/lib/api/leaderboards";
import {
  DEFAULT_HOME_LEADERBOARD_GAME,
  formatLeaderboardMetric,
  GAME_LEADERBOARD_CONFIGS,
  HOME_LEADERBOARD_TABS,
  resolveHomeLeaderboardGame,
  resolveInitialLeaderboardCategory,
} from "./game-leaderboard";

describe("GAME_LEADERBOARD_CONFIGS", () => {
  it("covers every LeaderboardGame and stays synchronized with leaderboardCategories", () => {
    for (const game of leaderboardGameSchema.options) {
      const config = GAME_LEADERBOARD_CONFIGS[game];
      const expectedCategories = leaderboardCategories[game];

      expect(config.game).toBe(game);
      expect(config.route).toMatch(/^\/[a-z-]+$/);
      expect(config.title.length).toBeGreaterThan(0);
      expect(config.subtitle.length).toBeGreaterThan(0);
      expect(config.emptyMessage.length).toBeGreaterThan(0);

      if (expectedCategories === null) {
        expect(config.categories).toBeNull();
        expect(config.defaultCategory).toBeNull();
      } else {
        expect(config.categories?.map((item) => item.value)).toEqual([
          ...expectedCategories,
        ]);
        expect(config.defaultCategory).toBe(expectedCategories[0]);
      }
    }
  });
});

describe("resolveInitialLeaderboardCategory", () => {
  it("returns null for uncategorized games even when preferredCategory is provided", () => {
    expect(resolveInitialLeaderboardCategory("matrix", "4")).toBeNull();
    expect(resolveInitialLeaderboardCategory("reverse_recall", "3")).toBeNull();
    expect(resolveInitialLeaderboardCategory("speed_blitz", null)).toBeNull();
  });

  it("uses valid preferred categories and falls back to default for invalid or missing ones", () => {
    expect(resolveInitialLeaderboardCategory("sudoku", "6")).toBe("6");
    expect(resolveInitialLeaderboardCategory("sudoku", "9")).toBe("9");
    expect(resolveInitialLeaderboardCategory("sudoku", "99")).toBe("4");
    expect(resolveInitialLeaderboardCategory("sudoku", undefined)).toBe("4");

    expect(resolveInitialLeaderboardCategory("logic_grid", "4")).toBe("4");
    expect(resolveInitialLeaderboardCategory("logic_grid", null)).toBe("3");

    expect(resolveInitialLeaderboardCategory("n_back", "3")).toBe("3");
    expect(resolveInitialLeaderboardCategory("n_back", "4")).toBe("2");
  });
});

describe("formatLeaderboardMetric", () => {
  it("formats Visual Matrix levels with isolated Western numerals", () => {
    expect(formatLeaderboardMetric("matrix", 7)).toEqual({
      prefix: "المستوى",
      numberText: "7",
      suffix: null,
      standaloneText: null,
      plainText: "المستوى 7",
    });
  });

  it("formats N-Back accuracies cleanly up to two decimals", () => {
    expect(formatLeaderboardMetric("n_back", 85).plainText).toBe("85%");
    expect(formatLeaderboardMetric("n_back", 91.666).plainText).toBe("91.67%");
    expect(formatLeaderboardMetric("n_back", 100).numberText).toBe("100%");
    expect(formatLeaderboardMetric("n_back", -5).plainText).toBe("0%");
  });

  it("formats Sudoku and Logic Grid solve counts with MSA singular, dual, and plural rules", () => {
    expect(formatLeaderboardMetric("sudoku", 0).plainText).toBe("0 حلول");
    expect(formatLeaderboardMetric("sudoku", 1)).toEqual({
      prefix: null,
      numberText: null,
      suffix: null,
      standaloneText: "حل واحد",
      plainText: "حل واحد",
    });
    expect(formatLeaderboardMetric("sudoku", 2).standaloneText).toBe("حلّان");
    expect(formatLeaderboardMetric("logic_grid", 3).plainText).toBe("3 حلول");
    expect(formatLeaderboardMetric("logic_grid", 10).plainText).toBe("10 حلول");
    expect(formatLeaderboardMetric("sudoku", 11).plainText).toBe("11 حلًا");
    expect(formatLeaderboardMetric("sudoku", 25).plainText).toBe("25 حلًا");
    expect(formatLeaderboardMetric("sudoku", 100).plainText).toBe("100 حل");
  });

  it("formats Reverse Sequence Recall lengths using MSA digit nouns", () => {
    expect(formatLeaderboardMetric("reverse_recall", 1).standaloneText).toBe(
      "رقم واحد",
    );
    expect(formatLeaderboardMetric("reverse_recall", 2).standaloneText).toBe("رقمان");
    expect(formatLeaderboardMetric("reverse_recall", 5).plainText).toBe("5 أرقام");
    expect(formatLeaderboardMetric("reverse_recall", 9).plainText).toBe("9 أرقام");
    expect(formatLeaderboardMetric("reverse_recall", 12).plainText).toBe("12 رقمًا");
  });

  it("formats Weekend Speed Blitz scores consistently with points label", () => {
    expect(formatLeaderboardMetric("speed_blitz", 0).plainText).toBe("0 نقطة");
    expect(formatLeaderboardMetric("speed_blitz", 24)).toEqual({
      prefix: null,
      numberText: "24",
      suffix: "نقطة",
      standaloneText: null,
      plainText: "24 نقطة",
    });
  });
});

describe("HOME_LEADERBOARD_TABS", () => {
  it("leads with Speed Blitz weekly and covers every leaderboard game uniquely", () => {
    expect(DEFAULT_HOME_LEADERBOARD_GAME).toBe("speed_blitz");
    expect(HOME_LEADERBOARD_TABS[0]?.game).toBe("speed_blitz");
    expect(HOME_LEADERBOARD_TABS).toHaveLength(leaderboardGameSchema.options.length);

    const games = HOME_LEADERBOARD_TABS.map((tab) => tab.game);
    expect(new Set(games)).toEqual(new Set(leaderboardGameSchema.options));

    for (const tab of HOME_LEADERBOARD_TABS) {
      expect(tab.label.length).toBeGreaterThan(0);
    }
    expect(HOME_LEADERBOARD_TABS.find((tab) => tab.game === "n_back")?.labelBidi).toBe(
      true,
    );
  });
});

describe("resolveHomeLeaderboardGame", () => {
  it("returns valid leaderboard games and falls back to speed_blitz otherwise", () => {
    for (const game of leaderboardGameSchema.options) {
      expect(resolveHomeLeaderboardGame(game)).toBe(game);
    }

    expect(resolveHomeLeaderboardGame(undefined)).toBe("speed_blitz");
    expect(resolveHomeLeaderboardGame(null)).toBe("speed_blitz");
    expect(resolveHomeLeaderboardGame("")).toBe("speed_blitz");
    expect(resolveHomeLeaderboardGame("daily_connections")).toBe("speed_blitz");
    expect(resolveHomeLeaderboardGame("unknown")).toBe("speed_blitz");
  });
});
