import { describe, expect, it } from "vitest";

import { buildMeResponse, meResponseSchema } from "@/lib/api/me";

const EMPTY_INPUT = {
  profile: null,
  stats: null,
  progress: [],
  achievementCatalog: [],
  unlockedAchievements: [],
  challengeCompleted: false,
};

describe("buildMeResponse", () => {
  it("describes a fresh account honestly with zeroed values", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({ ...EMPTY_INPUT, today: "2026-11-22" }),
    );

    expect(response.profile).toEqual({
      displayName: null,
      timezone: "Asia/Riyadh",
    });
    expect(response.xp).toEqual({ total: 0, today: 0, day: null });
    expect(response.rank).toEqual({
      level: 1,
      name: "مبتدئ",
      threshold: 0,
      next: { level: 2, name: "متدرّب", threshold: 300 },
      xpToNext: 300,
    });
    expect(response.streak).toEqual({ current: 0, best: 0, lastDay: null });
    expect(response.progress).toEqual([]);
    expect(response.achievements).toEqual([]);
    // 2026-11-22 is a Sunday: the sudoku challenge.
    expect(response.dailyChallenge).toEqual({
      date: "2026-11-22",
      game: "sudoku",
      kind: "any_solve",
      threshold: null,
      status: "pending",
    });
  });

  it("derives rank progress from total XP and the day's challenge", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-25",
        stats: {
          total_xp: 1_650,
          xp_today: 120,
          xp_day: "2026-11-25",
          current_streak: 4,
          best_streak: 9,
          streak_last_day: "2026-11-25",
        },
        challengeCompleted: true,
      }),
    );

    expect(response.rank).toEqual({
      level: 4,
      name: "متنبّه",
      threshold: 1_500,
      next: { level: 5, name: "فطِن", threshold: 2_500 },
      xpToNext: 850,
    });
    expect(response.xp).toEqual({
      total: 1_650,
      today: 120,
      day: "2026-11-25",
    });
    expect(response.streak).toEqual({
      current: 4,
      best: 9,
      lastDay: "2026-11-25",
    });
    // 2026-11-25 is a Wednesday: complete a length-5 reverse recall.
    expect(response.dailyChallenge).toEqual({
      date: "2026-11-25",
      game: "reverse_recall",
      kind: "best_length",
      threshold: 5,
      status: "done",
    });
  });

  it("serializes progress rows into the camelCase contract", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-22",
        progress: [
          {
            game: "sudoku",
            best_level: 0,
            best_score: 0,
            best_length: 0,
            solves: 4,
            plays: 5,
            unlocked: { "6": true, "9": false },
          },
        ],
      }),
    );

    expect(response.progress).toEqual([
      {
        game: "sudoku",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 4,
        plays: 5,
        unlocked: { "6": true, "9": false },
      },
    ]);
  });

  it("orders achievements by catalog, then unlocked extras alphabetically", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-22",
        achievementCatalog: [
          { key: "streak_3", title: "ثلاثة أيام", description: "سلسلة 3" },
          { key: "first_result", title: "أول نتيجة", description: "أول لعبة" },
        ],
        unlockedAchievements: [
          { achievement_key: "zz_extra", unlocked_at: "2026-11-20T10:00:00Z" },
          { achievement_key: "first_result", unlocked_at: "2026-11-19T10:00:00Z" },
          { achievement_key: "aa_extra", unlocked_at: "2026-11-21T10:00:00Z" },
        ],
      }),
    );

    expect(response.achievements).toEqual([
      {
        key: "streak_3",
        title: "ثلاثة أيام",
        description: "سلسلة 3",
        unlockedAt: null,
      },
      {
        key: "first_result",
        title: "أول نتيجة",
        description: "أول لعبة",
        unlockedAt: "2026-11-19T10:00:00Z",
      },
      {
        key: "aa_extra",
        title: "aa_extra",
        description: "",
        unlockedAt: "2026-11-21T10:00:00Z",
      },
      {
        key: "zz_extra",
        title: "zz_extra",
        description: "",
        unlockedAt: "2026-11-20T10:00:00Z",
      },
    ]);
  });

  it("keeps the profile timezone when the row exists", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-22",
        profile: { display_name: "عبدالله", timezone: "Asia/Riyadh" },
      }),
    );

    expect(response.profile).toEqual({
      displayName: "عبدالله",
      timezone: "Asia/Riyadh",
    });
  });
});
