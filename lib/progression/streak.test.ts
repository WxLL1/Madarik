import { describe, expect, it } from "vitest";

import {
  recomputeStreakFromDays,
  resolveNewStreakMilestones,
  STREAK_MILESTONES,
} from "./streak";

describe("recomputeStreakFromDays", () => {
  it("returns zeros with no result days", () => {
    expect(recomputeStreakFromDays([], "2026-01-05")).toEqual({
      current: 0,
      best: 0,
    });
  });

  it("counts a single result day today as a live streak of one", () => {
    expect(recomputeStreakFromDays(["2026-01-05"], "2026-01-05")).toEqual({
      current: 1,
      best: 1,
    });
  });

  it("keeps a streak ending yesterday alive (at risk)", () => {
    expect(recomputeStreakFromDays(["2026-01-04"], "2026-01-05")).toEqual({
      current: 1,
      best: 1,
    });
  });

  it("breaks the streak when the last result is older than yesterday", () => {
    expect(recomputeStreakFromDays(["2026-01-03"], "2026-01-05")).toEqual({
      current: 0,
      best: 1,
    });
  });

  it("counts consecutive days ending today", () => {
    const days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"];

    expect(recomputeStreakFromDays(days, "2026-01-05")).toEqual({
      current: 5,
      best: 5,
    });
  });

  it("counts a run ending yesterday without today's result yet", () => {
    const days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"];

    expect(recomputeStreakFromDays(days, "2026-01-05")).toEqual({
      current: 4,
      best: 4,
    });
  });

  it("is idempotent on a same-day recomputation", () => {
    const days = ["2026-01-04", "2026-01-05"];

    const first = recomputeStreakFromDays(days, "2026-01-05");
    const second = recomputeStreakFromDays([...days, "2026-01-05"], "2026-01-05");

    expect(second).toEqual(first);
    expect(second).toEqual({ current: 2, best: 2 });
  });

  it("collapses duplicate result days — a day can never double-count", () => {
    const days = ["2026-01-05", "2026-01-05", "2026-01-05", "2026-01-04", "2026-01-04"];

    expect(recomputeStreakFromDays(days, "2026-01-05")).toEqual({
      current: 2,
      best: 2,
    });
  });

  it("works regardless of input order", () => {
    const days = ["2026-01-05", "2026-01-03", "2026-01-04"];

    expect(recomputeStreakFromDays(days, "2026-01-05")).toEqual({
      current: 3,
      best: 3,
    });
  });

  it("preserves the best streak across a break", () => {
    const days = [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
      "2026-01-08",
      "2026-01-09",
      "2026-01-10",
      "2026-01-20",
    ];

    expect(recomputeStreakFromDays(days, "2026-01-20")).toEqual({
      current: 1,
      best: 10,
    });
  });

  it("picks the longest run when an older run beats the current one", () => {
    const days = [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
      "2026-01-05",
      "2026-01-19",
      "2026-01-20",
    ];

    expect(recomputeStreakFromDays(days, "2026-01-20")).toEqual({
      current: 2,
      best: 5,
    });
  });

  it("crosses month and year boundaries", () => {
    const monthEnd = ["2026-01-30", "2026-01-31", "2026-02-01"];
    const yearEnd = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"];

    expect(recomputeStreakFromDays(monthEnd, "2026-02-01")).toEqual({
      current: 3,
      best: 3,
    });
    expect(recomputeStreakFromDays(yearEnd, "2027-01-02")).toEqual({
      current: 4,
      best: 4,
    });
  });

  it("crosses leap-day boundaries", () => {
    const leap = ["2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01"];
    const nonLeap = ["2025-02-28", "2025-03-01"];

    expect(recomputeStreakFromDays(leap, "2024-03-01")).toEqual({
      current: 4,
      best: 4,
    });
    expect(recomputeStreakFromDays(nonLeap, "2025-03-01")).toEqual({
      current: 2,
      best: 2,
    });
  });

  it("rejects a result day in the future", () => {
    expect(() => recomputeStreakFromDays(["2026-01-06"], "2026-01-05")).toThrow(
      RangeError,
    );
  });

  it.each(["", "2026-1-05", "2026-02-29", "2026-01-05T00:00:00Z"])(
    "rejects invalid result day %s",
    (day) => {
      expect(() => recomputeStreakFromDays([day], "2026-01-05")).toThrow(RangeError);
    },
  );

  it.each(["", "2026-1-05", "2026-02-29"])("rejects invalid today %s", (today) => {
    expect(() => recomputeStreakFromDays(["2026-01-05"], today)).toThrow(RangeError);
  });
});

describe("resolveNewStreakMilestones", () => {
  it("pins the milestone bonuses once each (PRD §5.4)", () => {
    expect(STREAK_MILESTONES).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
      { days: 14, xp: 100 },
      { days: 30, xp: 200 },
    ]);
  });

  it("grants nothing below the first threshold", () => {
    expect(resolveNewStreakMilestones(0, [])).toEqual([]);
    expect(resolveNewStreakMilestones(2, [])).toEqual([]);
  });

  it("grants each milestone exactly when the streak reaches it", () => {
    expect(resolveNewStreakMilestones(3, [])).toEqual([{ days: 3, xp: 25 }]);
    expect(resolveNewStreakMilestones(6, [])).toEqual([{ days: 3, xp: 25 }]);
    expect(resolveNewStreakMilestones(7, [])).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
    ]);
    expect(resolveNewStreakMilestones(13, [])).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
    ]);
    expect(resolveNewStreakMilestones(14, [])).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
      { days: 14, xp: 100 },
    ]);
    expect(resolveNewStreakMilestones(30, [])).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
      { days: 14, xp: 100 },
      { days: 30, xp: 200 },
    ]);
    expect(resolveNewStreakMilestones(100, [])).toEqual([
      { days: 3, xp: 25 },
      { days: 7, xp: 50 },
      { days: 14, xp: 100 },
      { days: 30, xp: 200 },
    ]);
  });

  it("never re-grants an already-granted milestone", () => {
    expect(resolveNewStreakMilestones(3, [3])).toEqual([]);
    expect(resolveNewStreakMilestones(7, [3])).toEqual([{ days: 7, xp: 50 }]);
    expect(resolveNewStreakMilestones(7, [3, 7])).toEqual([]);
    expect(resolveNewStreakMilestones(30, [3, 7, 14, 30])).toEqual([]);
  });

  it("does not re-grant after a break re-reaches a threshold", () => {
    // The streak broke after day 3 was granted years ago; a fresh streak of 3
    // must not pay the +25 again.
    expect(resolveNewStreakMilestones(3, [3, 7, 14])).toEqual([]);
  });

  it("skips a granted milestone even when it is jumped past", () => {
    // Defensive: streaks can only grow by one day, but an import could seed a
    // larger state — a granted future milestone stays granted.
    expect(resolveNewStreakMilestones(3, [7])).toEqual([{ days: 3, xp: 25 }]);
  });

  it("rejects an invalid current streak", () => {
    expect(() => resolveNewStreakMilestones(-1, [])).toThrow(RangeError);
    expect(() => resolveNewStreakMilestones(2.5, [])).toThrow(RangeError);
  });

  it("rejects an unknown granted milestone", () => {
    expect(() => resolveNewStreakMilestones(3, [5])).toThrow(RangeError);
  });
});
