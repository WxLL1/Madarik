import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { buildMeResponse, type MeResponse } from "@/lib/api/me";
import { getMeFetchMessage } from "@/lib/hooks/fetch-me";
import {
  formatProfileAchievements,
  formatProfileDate,
  formatProfileGameBests,
  resolveProfilePageState,
  splitArabicBidiTokens,
} from "./profile-view";

function createSampleMe(overrides: Partial<MeResponse> = {}): MeResponse {
  const base = buildMeResponse({
    today: "2026-12-01",
    profile: { display_name: "سارة", timezone: "Asia/Riyadh" },
    stats: {
      total_xp: 1_240,
      xp_today: 180,
      xp_day: "2026-12-01",
      current_streak: 5,
      best_streak: 12,
      streak_last_day: "2026-12-01",
    },
    progress: [
      {
        game: "daily_puzzle",
        best_level: 0,
        best_score: 5,
        best_length: 0,
        solves: 2,
        plays: 6,
        unlocked: {},
      },
      {
        game: "word_connections",
        best_level: 0,
        best_score: 0,
        best_length: 0,
        solves: 4,
        plays: 5,
        unlocked: {},
      },
      {
        game: "matrix",
        best_level: 7,
        best_score: 7,
        best_length: 0,
        solves: 0,
        plays: 4,
        unlocked: {},
      },
      {
        game: "sudoku",
        best_level: 0,
        best_score: 0,
        best_length: 0,
        solves: 4,
        plays: 4,
        unlocked: { "6": true, "9": false },
      },
      {
        game: "logic_grid",
        best_level: 0,
        best_score: 0,
        best_length: 0,
        solves: 2,
        plays: 2,
        unlocked: {},
      },
      {
        game: "n_back",
        best_level: 0,
        best_score: 92,
        best_length: 0,
        solves: 0,
        plays: 5,
        unlocked: { level: 3 },
      },
      {
        game: "reverse_recall",
        best_level: 0,
        best_score: 0,
        best_length: 8,
        solves: 0,
        plays: 3,
        unlocked: {},
      },
      {
        game: "speed_blitz",
        best_level: 0,
        best_score: 145,
        best_length: 0,
        solves: 0,
        plays: 9,
        unlocked: {},
      },
    ],
    achievementCatalog: [
      {
        key: "first_result",
        title: "البداية",
        description: "أول نتيجة مسجّلة في أي لعبة.",
      },
      {
        key: "streak_3",
        title: "سلسلة 3",
        description: "بلوغ سلسلة 3 أيام متتالية.",
      },
      {
        key: "sudoku_9x9",
        title: "سودوكو 9×9",
        description: "أول حل لشبكة 9×9.",
      },
    ],
    unlockedAchievements: [
      { achievement_key: "first_result", unlocked_at: "2026-11-28T12:00:00Z" },
      { achievement_key: "streak_3", unlocked_at: "2026-11-30T12:00:00Z" },
    ],
    challengeCompleted: true,
  });

  return {
    ...base,
    ...overrides,
  };
}

describe("formatProfileDate", () => {
  it("formats valid ISO dates with Western digits and returns null for invalid inputs", () => {
    const longDate = formatProfileDate("2026-11-28T12:00:00Z", "long");
    expect(longDate).not.toBeNull();
    expect(longDate).toMatch(/[0-9]/);
    expect(longDate).not.toMatch(/[٠-٩]/);

    expect(formatProfileDate("not-a-date", "medium")).toBeNull();
    expect(formatProfileDate(null)).toBeNull();
  });
});

describe("formatProfileGameBests", () => {
  it("formats all 9 canonical games with honest empty states when unplayed", () => {
    const emptyBests = formatProfileGameBests([]);
    expect(emptyBests).toHaveLength(9);
    expect(emptyBests.map((item) => item.game)).toEqual([
      "daily_puzzle",
      "word_connections",
      "matrix",
      "sudoku",
      "logic_grid",
      "n_back",
      "reverse_recall",
      "roots",
      "speed_blitz",
    ]);
    for (const item of emptyBests) {
      expect(item.hasData).toBe(false);
      expect(item.primaryMetric).toBeNull();
      expect(item.detailBadges).toEqual([]);
    }
  });

  it("formats recorded metrics and adaptive unlocks for all 8 games", () => {
    const me = createSampleMe();
    const bests = formatProfileGameBests(me.progress);
    const byGame = new Map(bests.map((entry) => [entry.game, entry]));

    expect(byGame.get("daily_puzzle")?.primaryMetric).toEqual({
      prefix: "أفضل نتيجة يومية:",
      numberText: "5/6",
      suffix: "مراحل",
    });
    expect(byGame.get("word_connections")?.primaryMetric).toEqual({
      prefix: "الألغاز المحلولة:",
      numberText: "4",
      suffix: null,
    });
    expect(byGame.get("matrix")).toMatchObject({
      hasData: true,
      primaryMetric: { prefix: "أفضل مستوى:", numberText: "7", suffix: null },
      playsText: "4",
    });
    expect(byGame.get("sudoku")).toMatchObject({
      hasData: true,
      primaryMetric: { prefix: "الألغاز المحلولة:", numberText: "4", suffix: null },
      detailBadges: [
        { text: "4×4", bidi: true },
        { text: "6×6", bidi: true },
      ],
    });
    expect(byGame.get("logic_grid")).toMatchObject({
      hasData: true,
      primaryMetric: { prefix: "الألغاز المحلولة:", numberText: "2", suffix: null },
    });
    expect(byGame.get("n_back")).toMatchObject({
      hasData: true,
      primaryMetric: { prefix: "أفضل دقّة:", numberText: "92%", suffix: null },
      playsText: "5",
      detailBadges: [{ text: "3-Back", bidi: true }],
    });
    expect(byGame.get("reverse_recall")).toMatchObject({
      hasData: true,
      primaryMetric: { prefix: "أفضل طول:", numberText: "8", suffix: "أرقام" },
      playsText: "3",
    });
    expect(byGame.get("speed_blitz")).toMatchObject({
      hasData: true,
      featured: true,
      primaryMetric: { prefix: "أفضل نتيجة شخصية:", numberText: "145", suffix: "نقطة" },
      playsText: "9",
    });
  });

  it("recovers safely when unlocked jsonb contains unexpected values", () => {
    const bests = formatProfileGameBests([
      {
        game: "sudoku",
        bestLevel: 0,
        bestScore: 0,
        bestLength: 0,
        solves: 1,
        plays: 1,
        unlocked: "corrupted-json",
      },
      {
        game: "n_back",
        bestLevel: 0,
        bestScore: 85,
        bestLength: 0,
        solves: 0,
        plays: 1,
        unlocked: { level: 99 },
      },
    ]);
    const byGame = new Map(bests.map((entry) => [entry.game, entry]));
    expect(byGame.get("sudoku")?.detailBadges).toEqual([{ text: "4×4", bidi: true }]);
    expect(byGame.get("n_back")?.detailBadges).toEqual([
      { text: "2-Back", bidi: true },
    ]);
  });
});

describe("formatProfileAchievements", () => {
  it("counts unlocked achievements and preserves locked state metadata", () => {
    const me = createSampleMe();
    const summary = formatProfileAchievements(me.achievements);

    expect(summary.unlockedCount).toBe(2);
    expect(summary.totalCount).toBe(3);
    expect(summary.items[0]).toMatchObject({
      key: "first_result",
      title: "البداية",
      unlocked: true,
    });
    expect(summary.items[0]?.unlockedDateText).not.toBeNull();
    expect(summary.items[2]).toMatchObject({
      key: "sudoku_9x9",
      title: "سودوكو 9×9",
      description: "أول حل لشبكة 9×9.",
      unlocked: false,
      unlockedDateText: null,
    });
  });

  it("isolates mixed bidi tokens such as 3-Back, 6×6, and percentages inside Arabic sentences", () => {
    expect(splitArabicBidiTokens("جلسة 3-Back بدقة 80% أو أعلى.")).toEqual([
      { text: "جلسة ", bidi: false },
      { text: "3-Back", bidi: true },
      { text: " بدقة ", bidi: false },
      { text: "80%", bidi: true },
      { text: " أو أعلى.", bidi: false },
    ]);
    expect(splitArabicBidiTokens("سودوكو 6×6")).toEqual([
      { text: "سودوكو ", bidi: false },
      { text: "6×6", bidi: true },
    ]);
  });
});

describe("resolveProfilePageState", () => {
  it("handles loading, unauthorized, retryable error, and ready states", () => {
    expect(
      resolveProfilePageState({
        sessionName: "سارة",
        meStatus: "pending",
        meData: undefined,
      }),
    ).toEqual({ kind: "loading" });

    expect(
      resolveProfilePageState({
        sessionName: "سارة",
        meStatus: "error",
        meData: undefined,
        meErrorCode: "UNAUTHORIZED",
      }),
    ).toEqual({
      kind: "unauthorized",
      message: getMeFetchMessage("UNAUTHORIZED"),
    });

    expect(
      resolveProfilePageState({
        sessionName: "سارة",
        meStatus: "error",
        meData: undefined,
        meErrorCode: "NETWORK_ERROR",
      }),
    ).toEqual({
      kind: "error",
      code: "NETWORK_ERROR",
      message: getMeFetchMessage("NETWORK_ERROR"),
      retryable: true,
    });

    const ready = resolveProfilePageState({
      sessionName: "عبدالله",
      meStatus: "success",
      meData: createSampleMe(),
    });
    expect(ready).toMatchObject({
      kind: "ready",
      identity: { displayName: "سارة", initial: "س" },
      rank: { level: 3, name: "ناشط", percent: 63 },
      xp: { totalText: "1,240", todayText: "180", dailyCapText: "1,000" },
      streak: {
        current: 5,
        best: 12,
        lastDay: "2026-12-01",
        freezesAvailable: 0,
      },
      timezone: "Asia/Riyadh",
      dailyChallenge: { status: "done" },
      achievements: { unlockedCount: 2, totalCount: 3 },
    });
  });

  it("keeps lib/profile/profile-view.ts pure (zero React or Next imports)", () => {
    const modulePath = join(
      fileURLToPath(new URL(".", import.meta.url)),
      "profile-view.ts",
    );
    const source = readFileSync(modulePath, "utf8");
    expect(source).not.toMatch(/from\s+["'](?:react|react-dom|next)/);
  });
});
