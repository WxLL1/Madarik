import { describe, expect, it } from "vitest";

import { buildMeResponse, type MeResponse } from "@/lib/api/me";
import { hasServerProgress } from "./import-eligibility";

type BuildMeInput = Parameters<typeof buildMeResponse>[0];

function createMe(overrides: Partial<BuildMeInput> = {}): MeResponse {
  return buildMeResponse({
    today: "2026-11-29",
    profile: { display_name: "عبدالله", timezone: "Asia/Riyadh" },
    stats: null,
    progress: [],
    achievementCatalog: [
      { key: "first_result", title: "أول نتيجة", description: "أول لعبة" },
    ],
    unlockedAchievements: [],
    challengeCompleted: false,
    ...overrides,
  });
}

describe("hasServerProgress", () => {
  it("reads a fresh account as eligible", () => {
    expect(hasServerProgress(createMe())).toBe(false);
  });

  it("reads any XP as progress", () => {
    expect(
      hasServerProgress(
        createMe({
          stats: {
            total_xp: 1,
            xp_today: 0,
            xp_day: null,
            current_streak: 0,
            best_streak: 0,
            streak_last_day: null,
          },
        }),
      ),
    ).toBe(true);
  });

  it("reads any streak as progress", () => {
    expect(
      hasServerProgress(
        createMe({
          stats: {
            total_xp: 0,
            xp_today: 0,
            xp_day: null,
            current_streak: 0,
            best_streak: 2,
            streak_last_day: null,
          },
        }),
      ),
    ).toBe(true);
  });

  it("reads any per-game progress row as progress", () => {
    expect(
      hasServerProgress(
        createMe({
          progress: [
            {
              game: "matrix",
              best_level: 0,
              best_score: 0,
              best_length: 0,
              solves: 0,
              plays: 1,
              unlocked: {},
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("reads any achievement unlock as progress", () => {
    expect(
      hasServerProgress(
        createMe({
          unlockedAchievements: [
            { achievement_key: "first_result", unlocked_at: "2026-11-28T10:00:00Z" },
          ],
        }),
      ),
    ).toBe(true);
  });
});
