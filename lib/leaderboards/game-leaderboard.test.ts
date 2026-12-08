import { describe, expect, it } from "vitest";

import {
  DEFAULT_HOME_LEADERBOARD_GAME,
  formatLeaderboardMetric,
  GAME_LEADERBOARD_CONFIGS,
  HOME_LEADERBOARD_TABS,
  resolveHomeLeaderboardGame,
  resolveInitialLeaderboardCategory,
} from "@/lib/leaderboards/game-leaderboard";

describe("game leaderboard catalog", () => {
  it("restricts leaderboard configs and tabs to speed_blitz, weekly_xp, and xp", () => {
    expect(DEFAULT_HOME_LEADERBOARD_GAME).toBe("speed_blitz");
    expect(HOME_LEADERBOARD_TABS.map((tab) => tab.game)).toEqual([
      "speed_blitz",
      "weekly_xp",
      "xp",
    ]);
    expect(Object.keys(GAME_LEADERBOARD_CONFIGS).sort()).toEqual([
      "speed_blitz",
      "weekly_xp",
      "xp",
    ]);
  });

  it("falls back to speed_blitz for removed or unknown board keys", () => {
    for (const removed of [
      "matrix",
      "sudoku",
      "logic_grid",
      "n_back",
      "reverse_recall",
      "daily_puzzle",
      "word_connections",
      "",
      null,
      undefined,
    ]) {
      expect(resolveHomeLeaderboardGame(removed)).toBe("speed_blitz");
    }
    expect(resolveHomeLeaderboardGame("weekly_xp")).toBe("weekly_xp");
    expect(resolveHomeLeaderboardGame("xp")).toBe("xp");
  });

  it("returns null category for speed_blitz, weekly_xp, and xp", () => {
    expect(resolveInitialLeaderboardCategory("speed_blitz", "4")).toBeNull();
    expect(resolveInitialLeaderboardCategory("weekly_xp", "4")).toBeNull();
    expect(resolveInitialLeaderboardCategory("xp", "2")).toBeNull();
  });
});

describe("formatLeaderboardMetric", () => {
  it("formats speed_blitz, weekly_xp, and xp scores with Western digits and Arabic unit", () => {
    expect(formatLeaderboardMetric("speed_blitz", 84)).toEqual({
      prefix: null,
      numberText: "84",
      suffix: "نقطة",
      standaloneText: null,
      plainText: "84 نقطة",
    });

    expect(formatLeaderboardMetric("weekly_xp", 420)).toEqual({
      prefix: null,
      numberText: "420",
      suffix: "نقطة",
      standaloneText: null,
      plainText: "420 نقطة",
    });

    expect(formatLeaderboardMetric("xp", 1420)).toEqual({
      prefix: null,
      numberText: "1420",
      suffix: "نقطة",
      standaloneText: null,
      plainText: "1420 نقطة",
    });
  });
});
