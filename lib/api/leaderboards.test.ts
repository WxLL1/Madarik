import { describe, expect, it } from "vitest";

import {
  leaderboardCategories,
  leaderboardGameSchema,
  leaderboardQuerySchema,
  leaderboardResponseSchema,
  leaderboardRowSchema,
  resolveLeaderboardCategory,
} from "@/lib/api/leaderboards";

describe("leaderboard contracts", () => {
  it("restricts supported leaderboard games to speed_blitz and xp", () => {
    expect(leaderboardGameSchema.options).toEqual(["speed_blitz", "xp"]);
    expect(leaderboardCategories).toEqual({
      speed_blitz: null,
      xp: null,
    });
  });

  it("accepts speed_blitz and xp without a category and rejects any category on them", () => {
    for (const game of ["speed_blitz", "xp"] as const) {
      expect(resolveLeaderboardCategory(game, undefined)).toEqual({
        ok: true,
        category: null,
      });
      expect(resolveLeaderboardCategory(game, null)).toEqual({
        ok: true,
        category: null,
      });
      expect(resolveLeaderboardCategory(game, "4")).toEqual({ ok: false });
    }
  });

  it("rejects removed game boards and unexpected fields", () => {
    for (const removed of ["matrix", "sudoku", "logic_grid", "n_back", "reverse_recall"]) {
      expect(leaderboardQuerySchema.safeParse({ game: removed }).success).toBe(false);
    }

    expect(
      leaderboardRowSchema.safeParse({
        displayName: "سارة",
        value: 150,
        achievedAt: "2026-12-01T12:00:00.000Z",
        userId: "user-1",
      }).success,
    ).toBe(false);

    expect(
      leaderboardResponseSchema.parse({
        game: "xp",
        category: null,
        rows: [
          {
            displayName: "سارة",
            value: 320,
            achievedAt: "2026-12-01T12:00:00.000Z",
          },
        ],
      }),
    ).toEqual({
      game: "xp",
      category: null,
      rows: [
        {
          displayName: "سارة",
          value: 320,
          achievedAt: "2026-12-01T12:00:00.000Z",
        },
      ],
    });
  });
});
