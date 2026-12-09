import { describe, expect, it } from "vitest";

import { buildMeResponse } from "@/lib/api/me";
import {
  buildPersonalPerformanceDashboard,
  buildRtlActivityHeatmap,
  classifyActivityIntensity,
} from "./performance-dashboard";

describe("personal performance dashboard (90-day RTL heatmap & personal averages)", () => {
  it("pads missing calendar dates into an ordered 90-day RTL matrix", () => {
    const me = buildMeResponse({
      today: "2026-12-09",
      profile: null,
      stats: null,
      progress: [],
      achievementCatalog: [],
      unlockedAchievements: [],
      challengeCompleted: false,
      recentDays: [
        { day: "2026-09-11", plays: 1, xp: 40 },
        { day: "2026-12-09", plays: 5, xp: 240 },
      ],
      gameAverages: [],
    });

    expect(me.recentDays).toHaveLength(90);
    expect(me.recentDays[0]?.day).toBe("2026-09-11");
    expect(me.recentDays[89]?.day).toBe("2026-12-09");

    const heatmap = buildRtlActivityHeatmap(me.recentDays);
    expect(heatmap.activeDays).toBe(2);
    expect(heatmap.totalPlays).toBe(6);
    expect(heatmap.totalXp).toBe(280);
    expect(heatmap.cells).toHaveLength(90);

    // Oldest cell sits on the far right (highest svgColIndex), today sits on the left (svgColIndex 0).
    const oldestCell = heatmap.cells[0]!;
    const todayCell = heatmap.cells[89]!;
    expect(oldestCell.svgColIndex).toBe(heatmap.weekCount - 1);
    expect(todayCell.svgColIndex).toBe(0);
    expect(oldestCell.level).toBe(1);
    expect(todayCell.level).toBe(4);
    expect(classifyActivityIntensity(0)).toBe(0);
  });

  it("pairs per-game personal averages with personal bests without cognitive claims", () => {
    const me = buildMeResponse({
      today: "2026-12-09",
      profile: null,
      stats: null,
      progress: [
        {
          game: "speed_blitz",
          best_level: 0,
          best_score: 74,
          best_length: 0,
          solves: 0,
          plays: 6,
          unlocked: {},
        },
        {
          game: "n_back",
          best_level: 3,
          best_score: 96,
          best_length: 0,
          solves: 5,
          plays: 7,
          unlocked: { level: 3 },
        },
        {
          game: "word_connections",
          best_level: 0,
          best_score: 0,
          best_length: 0,
          solves: 8,
          plays: 10,
          unlocked: {},
        },
      ],
      achievementCatalog: [],
      unlockedAchievements: [],
      challengeCompleted: false,
      recentDays: [{ day: "2026-12-09", plays: 3, xp: 150 }],
      gameAverages: [
        {
          game: "speed_blitz",
          plays: 6,
          avg_time_ms: null,
          avg_score: 58.5,
          avg_accuracy: 82.4,
        },
        {
          game: "n_back",
          plays: 7,
          avg_time_ms: null,
          avg_score: null,
          avg_accuracy: 88.2,
        },
        {
          game: "word_connections",
          plays: 10,
          avg_time_ms: 94_000,
          avg_score: null,
          avg_accuracy: 80,
        },
      ],
    });

    const dashboard = buildPersonalPerformanceDashboard(me);
    expect(dashboard.comparisons).toHaveLength(3);

    const blitz = dashboard.comparisons.find((c) => c.game === "speed_blitz")!;
    expect(blitz.bestSummary?.numberText).toBe("74");
    expect(blitz.averageMetrics).toEqual([
      { label: "متوسط النتيجة", numberText: "58.5", suffix: "نقطة" },
      { label: "متوسط الدقّة", numberText: "82.4%", suffix: null, bidiDir: "ltr" },
    ]);

    const wc = dashboard.comparisons.find((c) => c.game === "word_connections")!;
    expect(wc.averageMetrics).toEqual([
      { label: "متوسط الدقّة", numberText: "80%", suffix: null, bidiDir: "ltr" },
      { label: "متوسط الوقت", numberText: "1:34", suffix: null, bidiDir: "ltr" },
    ]);
  });
});
