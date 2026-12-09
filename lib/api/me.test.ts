import { describe, expect, it } from "vitest";

import {
  buildMeResponse,
  getReverseRecallProgress,
  getSpeedBlitzProgress,
  meResponseSchema,
} from "@/lib/api/me";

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
    expect(response.streak).toEqual({
      current: 0,
      best: 0,
      lastDay: null,
      freezesAvailable: 0,
    });
    expect(response.progress).toEqual([]);
    expect(response.achievements).toEqual([]);
    // 2026-11-22 is a Sunday: sudoku solve or word_connections solve.
    expect(response.dailyChallenge).toEqual({
      date: "2026-11-22",
      game: "sudoku",
      kind: "any_solve",
      threshold: null,
      choices: [
        { game: "sudoku", kind: "any_solve", threshold: null },
        { game: "word_connections", kind: "any_solve", threshold: null },
      ],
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
      freezesAvailable: 0,
    });
    // 2026-11-25 is a Wednesday: reverse_recall >= 5 or sudoku any_solve.
    expect(response.dailyChallenge).toEqual({
      date: "2026-11-25",
      game: "reverse_recall",
      kind: "best_length",
      threshold: 5,
      choices: [
        { game: "reverse_recall", kind: "best_length", threshold: 5 },
        { game: "sudoku", kind: "any_solve", threshold: null },
      ],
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

  it("keeps the streak alive when streak_last_day is Riyadh yesterday, while zeroing yesterday's xp.today", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-26",
        stats: {
          total_xp: 450,
          xp_today: 180,
          xp_day: "2026-11-25",
          current_streak: 4,
          best_streak: 9,
          streak_last_day: "2026-11-25",
        },
      }),
    );

    expect(response.streak).toEqual({
      current: 4,
      best: 9,
      lastDay: "2026-11-25",
      freezesAvailable: 0,
    });
    expect(response.xp).toEqual({
      total: 450,
      today: 0,
      day: "2026-11-25",
    });
  });

  it("zeros an expired streak when streak_last_day is older than Riyadh yesterday without freezes, and keeps it alive when freezesAvailable > 0", () => {
    const expired = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-27",
        stats: {
          total_xp: 450,
          xp_today: 180,
          xp_day: "2026-11-25",
          current_streak: 4,
          best_streak: 9,
          streak_last_day: "2026-11-25",
          freezes_available: 0,
        },
      }),
    );

    expect(expired.streak).toEqual({
      current: 0,
      best: 9,
      lastDay: "2026-11-25",
      freezesAvailable: 0,
    });
    expect(expired.xp).toEqual({
      total: 450,
      today: 0,
      day: "2026-11-25",
    });

    const freezeProtected = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-11-27",
        stats: {
          total_xp: 450,
          xp_today: 180,
          xp_day: "2026-11-25",
          current_streak: 7,
          best_streak: 9,
          streak_last_day: "2026-11-25",
          freezes_available: 1,
        },
      }),
    );

    expect(freezeProtected.streak).toEqual({
      current: 7,
      best: 9,
      lastDay: "2026-11-25",
      freezesAvailable: 1,
    });
  });
});

describe("getReverseRecallProgress", () => {
  it("returns the reverse_recall progress entry when present and undefined otherwise", () => {
    expect(getReverseRecallProgress(undefined)).toBeUndefined();

    const withoutRow = buildMeResponse({ ...EMPTY_INPUT, today: "2026-11-25" });
    expect(getReverseRecallProgress(withoutRow)).toBeUndefined();

    const withRow = buildMeResponse({
      ...EMPTY_INPUT,
      today: "2026-11-25",
      progress: [
        {
          game: "reverse_recall",
          best_level: 0,
          best_score: 0,
          best_length: 6,
          solves: 0,
          plays: 4,
          unlocked: {},
        },
      ],
    });
    expect(getReverseRecallProgress(withRow)).toEqual({
      game: "reverse_recall",
      bestLevel: 0,
      bestScore: 0,
      bestLength: 6,
      solves: 0,
      plays: 4,
      unlocked: {},
    });
  });
});

describe("getSpeedBlitzProgress", () => {
  it("returns the speed_blitz progress entry when present and undefined otherwise", () => {
    expect(getSpeedBlitzProgress(undefined)).toBeUndefined();

    const withoutRow = buildMeResponse({ ...EMPTY_INPUT, today: "2026-11-27" });
    expect(getSpeedBlitzProgress(withoutRow)).toBeUndefined();

    const withRow = buildMeResponse({
      ...EMPTY_INPUT,
      today: "2026-11-27",
      progress: [
        {
          game: "speed_blitz",
          best_level: 0,
          best_score: 74,
          best_length: 0,
          solves: 0,
          plays: 3,
          unlocked: {},
        },
      ],
    });
    expect(getSpeedBlitzProgress(withRow)).toEqual({
      game: "speed_blitz",
      bestLevel: 0,
      bestScore: 74,
      bestLength: 0,
      solves: 0,
      plays: 3,
      unlocked: {},
    });
  });

  it("expands sparse recent_days into 90 calendar days and maps game_averages cleanly", () => {
    const response = meResponseSchema.parse(
      buildMeResponse({
        ...EMPTY_INPUT,
        today: "2026-12-09",
        recentDays: [{ day: "2026-12-09", plays: 3, xp: 145 }],
        gameAverages: [
          {
            game: "word_connections",
            plays: 4,
            avg_time_ms: 82_000,
            avg_score: null,
            avg_accuracy: 75,
          },
        ],
      }),
    );

    expect(response.recentDays).toHaveLength(90);
    expect(response.recentDays[0]).toEqual({ day: "2026-09-11", plays: 0, xp: 0 });
    expect(response.recentDays[89]).toEqual({ day: "2026-12-09", plays: 3, xp: 145 });
    expect(response.gameAverages).toEqual([
      {
        game: "word_connections",
        plays: 4,
        avgTimeMs: 82_000,
        avgScore: null,
        avgAccuracy: 75,
      },
    ]);
  });
});
