import { describe, expect, it } from "vitest";

import {
  leaderboardCategories,
  leaderboardQuerySchema,
  leaderboardResponseSchema,
  resolveLeaderboardCategory,
} from "@/lib/api/leaderboards";

describe("resolveLeaderboardCategory", () => {
  it("accepts category-less boards only without a category", () => {
    expect(resolveLeaderboardCategory("matrix", null)).toEqual({
      ok: true,
      category: null,
    });
    expect(resolveLeaderboardCategory("reverse_recall", undefined)).toEqual({
      ok: true,
      category: null,
    });
    expect(resolveLeaderboardCategory("speed_blitz", null)).toEqual({
      ok: true,
      category: null,
    });
    expect(resolveLeaderboardCategory("matrix", "4")).toEqual({ ok: false });
  });

  it("requires the pinned category for per-size boards", () => {
    expect(resolveLeaderboardCategory("sudoku", "6")).toEqual({
      ok: true,
      category: "6",
    });
    expect(resolveLeaderboardCategory("n_back", "3")).toEqual({
      ok: true,
      category: "3",
    });
    expect(resolveLeaderboardCategory("logic_grid", "4")).toEqual({
      ok: true,
      category: "4",
    });
  });

  it("rejects missing or unknown categories", () => {
    expect(resolveLeaderboardCategory("sudoku", null)).toEqual({ ok: false });
    expect(resolveLeaderboardCategory("sudoku", "5")).toEqual({ ok: false });
    expect(resolveLeaderboardCategory("n_back", "4")).toEqual({ ok: false });
    expect(resolveLeaderboardCategory("logic_grid", "2")).toEqual({ ok: false });
  });

  it("pins exactly the §5.11 boards", () => {
    expect(Object.keys(leaderboardCategories).sort()).toEqual([
      "logic_grid",
      "matrix",
      "n_back",
      "reverse_recall",
      "speed_blitz",
      "sudoku",
    ]);
  });
});

describe("leaderboardQuerySchema", () => {
  it("accepts every pinned board", () => {
    expect(leaderboardQuerySchema.parse({ game: "sudoku", category: "9" })).toEqual({
      game: "sudoku",
      category: "9",
    });
    expect(leaderboardQuerySchema.parse({ game: "matrix" })).toEqual({
      game: "matrix",
    });
  });

  it("rejects the daily puzzle (no leaderboard) and unknown games", () => {
    expect(
      leaderboardQuerySchema.safeParse({ game: "daily_connections" }).success,
    ).toBe(false);
    expect(leaderboardQuerySchema.safeParse({ game: "chess" }).success).toBe(false);
    expect(leaderboardQuerySchema.safeParse({}).success).toBe(false);
  });
});

describe("leaderboardResponseSchema", () => {
  it("accepts top-20 rows without user ids", () => {
    expect(
      leaderboardResponseSchema.parse({
        game: "matrix",
        category: null,
        rows: [
          {
            displayName: "لاعب",
            value: 12,
            achievedAt: "2026-11-20T10:00:00Z",
          },
        ],
      }),
    ).toEqual({
      game: "matrix",
      category: null,
      rows: [{ displayName: "لاعب", value: 12, achievedAt: "2026-11-20T10:00:00Z" }],
    });
  });

  it("rejects rows that leak the user id or omit the display name", () => {
    expect(
      leaderboardResponseSchema.safeParse({
        game: "matrix",
        category: null,
        rows: [
          {
            userId: "u1",
            displayName: "لاعب",
            value: 12,
            achievedAt: "2026-11-20T10:00:00Z",
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      leaderboardResponseSchema.safeParse({
        game: "matrix",
        category: null,
        rows: [{ displayName: "", value: 12, achievedAt: "x" }],
      }).success,
    ).toBe(false);
  });
});
