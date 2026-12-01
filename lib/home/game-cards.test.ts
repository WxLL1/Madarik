import { describe, expect, it } from "vitest";

import { buildMeResponse, type MeResponse } from "@/lib/api/me";
import { GAME_KEYS, type GameKey } from "@/lib/progression/daily-challenges";
import { formatHomeGameCardProgress, HOME_GAME_CARDS } from "./game-cards";

function buildMeWithProgress(progress: MeResponse["progress"]): MeResponse {
  const base = buildMeResponse({
    today: "2026-11-30",
    profile: null,
    stats: null,
    progress: [],
    achievementCatalog: [],
    unlockedAchievements: [],
    challengeCompleted: false,
  });

  return {
    ...base,
    progress,
  };
}

describe("HOME_GAME_CARDS", () => {
  it("lists all seven canonical games in PRD §5.17 order with unique routes", () => {
    expect(HOME_GAME_CARDS).toHaveLength(GAME_KEYS.length);

    const keys = HOME_GAME_CARDS.map((card) => card.key);
    expect(new Set(keys)).toEqual(new Set<GameKey>(GAME_KEYS));
    expect(keys).toEqual([
      "daily_connections",
      "matrix",
      "sudoku",
      "logic_grid",
      "n_back",
      "reverse_recall",
      "speed_blitz",
    ]);

    expect(HOME_GAME_CARDS.map((card) => card.title)).toEqual([
      "لغز اليوم",
      "ذاكرة المصفوفة",
      "سودوكو الصغير",
      "الألغاز المنطقية",
      "N-Back",
      "الاستدعاء العكسي",
      "التحدّي السريع",
    ]);

    const hrefs = HOME_GAME_CARDS.map((card) => card.href);
    expect(new Set(hrefs).size).toBe(HOME_GAME_CARDS.length);
    for (const href of hrefs) {
      expect(href.startsWith("/")).toBe(true);
    }
  });

  it("marks only speed_blitz as the accent-forward featured card", () => {
    const featuredCards = HOME_GAME_CARDS.filter((card) => card.featured);
    expect(featuredCards).toHaveLength(1);
    expect(featuredCards[0]?.key).toBe("speed_blitz");
    expect(featuredCards[0]?.badgeNumber).toBe("90");
    expect(featuredCards[0]?.badgeUnit).toBe("ثانية");
  });
});

describe("formatHomeGameCardProgress", () => {
  it("returns null for guests, empty accounts, and zero-play rows", () => {
    for (const key of GAME_KEYS) {
      expect(formatHomeGameCardProgress(key, undefined)).toBeNull();
    }

    const zeroed = buildMeWithProgress([
      {
        game: "daily_connections",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 0,
        unlocked: {},
      },
      {
        game: "matrix",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 0,
        unlocked: {},
      },
      {
        game: "sudoku",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 1,
        unlocked: {},
      },
      {
        game: "logic_grid",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 1,
        unlocked: {},
      },
      {
        game: "n_back",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 0,
        unlocked: {},
      },
      {
        game: "reverse_recall",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 0,
        unlocked: {},
      },
      {
        game: "speed_blitz",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 0,
        unlocked: {},
      },
    ]);

    for (const key of GAME_KEYS) {
      expect(formatHomeGameCardProgress(key, zeroed)).toBeNull();
    }
  });

  it("formats signed-in server progress accurately for every game", () => {
    const me = buildMeWithProgress([
      {
        game: "daily_connections",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 5,
        unlocked: {},
      },
      {
        game: "matrix",
        bestLevel: 6,
        bestScore: 0,
        bestLength: 0,
        solves: 0,
        plays: 3,
        unlocked: {},
      },
      {
        game: "sudoku",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 4,
        plays: 4,
        unlocked: { "6": true, "9": false },
      },
      {
        game: "logic_grid",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 2,
        plays: 2,
        unlocked: {},
      },
      {
        game: "n_back",
        bestLevel: 0,
        bestScore: 105,
        bestLength: 0,
        solves: 0,
        plays: 3,
        unlocked: { level: 3 },
      },
      {
        game: "reverse_recall",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 7,
        solves: 0,
        plays: 2,
        unlocked: {},
      },
      {
        game: "speed_blitz",
        bestLevel: 0,
        bestScore: 42,
        bestLength: 0,
        solves: 0,
        plays: 4,
        unlocked: {},
      },
    ]);

    expect(formatHomeGameCardProgress("daily_connections", me)).toEqual({
      prefix: "الجولات المسجّلة:",
      numberText: "5",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("matrix", me)).toEqual({
      prefix: "أفضل مستوى:",
      numberText: "6",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("sudoku", me)).toEqual({
      prefix: "الألغاز المحلولة:",
      numberText: "4",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("logic_grid", me)).toEqual({
      prefix: "الألغاز المحلولة:",
      numberText: "2",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("n_back", me)).toEqual({
      prefix: "أفضل دقّة:",
      numberText: "100%",
      suffix: null,
    });
    expect(formatHomeGameCardProgress("reverse_recall", me)).toEqual({
      prefix: "أفضل طول:",
      numberText: "7",
      suffix: "أرقام",
    });
    expect(formatHomeGameCardProgress("speed_blitz", me)).toEqual({
      prefix: "أفضل نتيجة شخصية:",
      numberText: "42",
      suffix: "نقطة",
    });
  });
});
