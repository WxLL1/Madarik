import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { buildMeResponse, type MeResponse } from "@/lib/api/me";
import { getMeFetchMessage } from "@/lib/hooks/fetch-me";
import { getDailyChallengeForDate } from "@/lib/progression/daily-challenges";
import {
  formatDailyChallengeDisplay,
  formatRankProgressDisplay,
  formatWesternInteger,
  resolveProfileIdentity,
  resolveProfileStripState,
} from "./profile-strip";

function createSampleMe(overrides: Partial<MeResponse> = {}): MeResponse {
  const base = buildMeResponse({
    today: "2026-11-30",
    profile: { display_name: "عبدالله", timezone: "Asia/Riyadh" },
    stats: {
      total_xp: 1_240,
      xp_today: 90,
      xp_day: "2026-11-30",
      current_streak: 4,
      best_streak: 9,
      streak_last_day: "2026-11-30",
    },
    progress: [],
    achievementCatalog: [],
    unlockedAchievements: [],
    challengeCompleted: false,
  });

  return {
    ...base,
    ...overrides,
  };
}

describe("formatWesternInteger", () => {
  it("formats integers with Western digits and comma separators", () => {
    expect(formatWesternInteger(0)).toBe("0");
    expect(formatWesternInteger(1_240)).toBe("1,240");
    expect(formatWesternInteger(18_500)).toBe("18,500");
    expect(formatWesternInteger(-5)).toBe("0");
  });
});

describe("resolveProfileIdentity", () => {
  it("prefers profile displayName, falls back to session name, then a neutral label", () => {
    expect(resolveProfileIdentity("سارة", "أحمد")).toEqual({
      displayName: "سارة",
      initial: "س",
    });
    expect(resolveProfileIdentity(null, "  أحمد  ")).toEqual({
      displayName: "أحمد",
      initial: "أ",
    });
    expect(resolveProfileIdentity("  ", null)).toEqual({
      displayName: "حسابك",
      initial: "",
    });
  });
});

describe("formatRankProgressDisplay", () => {
  it("computes mid-tier progress percentage and PRD §5.8 copy parts", () => {
    const me = createSampleMe();
    expect(formatRankProgressDisplay(me.rank, me.xp.total)).toEqual({
      level: 3,
      name: "ناشط",
      isMaxRank: false,
      currentXpText: "1,240",
      targetXpText: "1,500",
      nextRankName: "متنبّه",
      xpToNextText: "260",
      percent: 63,
    });
  });

  it("handles the top rank (أسطورة) without a next threshold", () => {
    const topMe = buildMeResponse({
      today: "2026-11-30",
      profile: null,
      stats: {
        total_xp: 18_400,
        xp_today: 0,
        xp_day: null,
        current_streak: 0,
        best_streak: 0,
        streak_last_day: null,
      },
      progress: [],
      achievementCatalog: [],
      unlockedAchievements: [],
      challengeCompleted: false,
    });

    expect(formatRankProgressDisplay(topMe.rank, topMe.xp.total)).toEqual({
      level: 10,
      name: "أسطورة",
      isMaxRank: true,
      currentXpText: "18,400",
      targetXpText: null,
      nextRankName: null,
      xpToNextText: null,
      percent: 100,
    });
  });
});

describe("formatDailyChallengeDisplay", () => {
  it.each([
    ["2026-11-29", "sudoku", "/sudoku", "سودوكو"],
    ["2026-11-30", "n_back", "/n-back", "N-Back"],
    ["2026-12-01", "matrix", "/matrix", "ذاكرة المصفوفة"],
    ["2026-12-02", "reverse_recall", "/reverse-recall", "الاستدعاء العكسي"],
    ["2026-12-03", "logic_grid", "/logic-grid", "الألغاز المنطقية"],
    ["2026-12-04", "speed_blitz", "/speed-blitz", "التحدّي السريع"],
    ["2026-12-05", "daily_puzzle", "/daily", "لغز اليوم"],
  ])(
    "formats %s (%s) challenge with the right route and Arabic summary",
    (date, expectedGame, expectedHref, expectedTitle) => {
      const target = getDailyChallengeForDate(date);
      const me = buildMeResponse({
        today: date,
        profile: null,
        stats: null,
        progress: [],
        achievementCatalog: [],
        unlockedAchievements: [],
        challengeCompleted: expectedGame === "speed_blitz",
      });

      const formatted = formatDailyChallengeDisplay(me.dailyChallenge);

      expect(formatted.game).toBe(target.game);
      expect(formatted.game).toBe(expectedGame);
      expect(formatted.href).toBe(expectedHref);
      expect(formatted.gameTitle).toBe(expectedTitle);
      expect(formatted.status).toBe(
        expectedGame === "speed_blitz" ? "done" : "pending",
      );
      expect(formatted.rewardXpText).toBe("50");
      expect(formatted.parts.length).toBeGreaterThan(0);
      expect(formatted.choices).toHaveLength(2);
      expect(formatted.choices[0]?.game).toBe(expectedGame);
    },
  );
});

describe("resolveProfileStripState", () => {
  it("stays loading while session or initial /api/me query is pending", () => {
    expect(
      resolveProfileStripState({
        sessionPending: true,
        user: null,
        meStatus: "pending",
        meData: undefined,
      }),
    ).toEqual({ kind: "loading" });

    expect(
      resolveProfileStripState({
        sessionPending: false,
        user: { name: "عبدالله" },
        meStatus: "pending",
        meData: undefined,
      }),
    ).toEqual({ kind: "loading" });
  });

  it("returns guest for unauthenticated visitors and expired-session 401s", () => {
    expect(
      resolveProfileStripState({
        sessionPending: false,
        user: null,
        meStatus: "pending",
        meData: undefined,
      }),
    ).toEqual({ kind: "guest" });

    expect(
      resolveProfileStripState({
        sessionPending: false,
        user: { name: "عبدالله" },
        meStatus: "error",
        meData: undefined,
        meErrorCode: "UNAUTHORIZED",
      }),
    ).toEqual({ kind: "guest" });
  });

  it("surfaces retryable /api/me errors honestly instead of trapping on loading", () => {
    expect(
      resolveProfileStripState({
        sessionPending: false,
        user: { name: "عبدالله" },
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
  });

  it("returns formatted server state when meData is present", () => {
    const meData = createSampleMe();
    const state = resolveProfileStripState({
      sessionPending: false,
      user: { name: "عبدالله" },
      meStatus: "success",
      meData,
    });

    expect(state).toMatchObject({
      kind: "ready",
      identity: { displayName: "عبدالله", initial: "ع" },
      rank: {
        level: 3,
        name: "ناشط",
        isMaxRank: false,
        currentXpText: "1,240",
        targetXpText: "1,500",
        nextRankName: "متنبّه",
        percent: 63,
      },
      xp: {
        totalText: "1,240",
        todayText: "90",
        dailyCapText: "1,000",
      },
      streak: {
        current: 4,
        best: 9,
        lastDay: "2026-11-30",
        freezesAvailable: 0,
      },
      timezone: "Asia/Riyadh",
      dailyChallenge: {
        game: "n_back",
        href: "/n-back",
        gameTitle: "N-Back",
        gameTitleBidi: true,
        status: "pending",
      },
    });
  });

  it("keeps lib/home/profile-strip.ts pure (zero React or Next imports)", () => {
    const modulePath = join(
      fileURLToPath(new URL(".", import.meta.url)),
      "profile-strip.ts",
    );
    const source = readFileSync(modulePath, "utf8");
    expect(source).not.toMatch(/from\s+["'](?:react|react-dom|next)/);
  });
});
