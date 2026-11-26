import { describe, expect, it } from "vitest";

import { updateStreak, type StreakState } from "./streak";

const emptyStreak = (): StreakState => ({
  current: 0,
  best: 0,
  lastDate: null,
});

describe("updateStreak", () => {
  it("starts at one on the first completed day", () => {
    expect(updateStreak(emptyStreak(), "2026-01-01")).toEqual({
      current: 1,
      best: 1,
      lastDate: "2026-01-01",
    });
  });

  it("increments the current streak when the last completion was yesterday", () => {
    const state: StreakState = {
      current: 4,
      best: 4,
      lastDate: "2026-01-04",
    };

    expect(updateStreak(state, "2026-01-05")).toEqual({
      current: 5,
      best: 5,
      lastDate: "2026-01-05",
    });
  });

  it("handles consecutive days across month and year boundaries", () => {
    const endOfMonth = updateStreak(
      { current: 2, best: 3, lastDate: "2026-01-30" },
      "2026-01-31",
    );
    const startOfMonth = updateStreak(endOfMonth, "2026-02-01");
    const startOfYear = updateStreak(
      { current: 8, best: 8, lastDate: "2026-12-31" },
      "2027-01-01",
    );

    expect(startOfMonth).toEqual({
      current: 4,
      best: 4,
      lastDate: "2026-02-01",
    });
    expect(startOfYear).toEqual({
      current: 9,
      best: 9,
      lastDate: "2027-01-01",
    });
  });

  it("recognizes yesterday across leap day", () => {
    expect(
      updateStreak({ current: 3, best: 5, lastDate: "2024-02-28" }, "2024-02-29"),
    ).toEqual({ current: 4, best: 5, lastDate: "2024-02-29" });
    expect(
      updateStreak({ current: 4, best: 5, lastDate: "2024-02-29" }, "2024-03-01"),
    ).toEqual({ current: 5, best: 5, lastDate: "2024-03-01" });
  });

  it("does not change any value on a same-day replay", () => {
    const state: StreakState = {
      current: 7,
      best: 10,
      lastDate: "2026-01-08",
    };

    const result = updateStreak(state, "2026-01-08");

    expect(result).toEqual(state);
    expect(result).toBe(state);
  });

  it.each([
    ["2026-01-03", "a short gap"],
    ["2025-12-31", "a long gap"],
  ])("resets to one after %s (%s)", (lastDate) => {
    const state: StreakState = {
      current: 9,
      best: 12,
      lastDate,
    };

    expect(updateStreak(state, "2026-01-05")).toEqual({
      current: 1,
      best: 12,
      lastDate: "2026-01-05",
    });
  });

  it("resets to one when the stored last date is in the future", () => {
    const state: StreakState = {
      current: 6,
      best: 9,
      lastDate: "2026-01-06",
    };

    expect(updateStreak(state, "2026-01-05")).toEqual({
      current: 1,
      best: 9,
      lastDate: "2026-01-05",
    });
  });

  it("preserves a best streak larger than the new current streak", () => {
    expect(
      updateStreak({ current: 3, best: 20, lastDate: "2026-01-04" }, "2026-01-05"),
    ).toEqual({ current: 4, best: 20, lastDate: "2026-01-05" });
  });

  it("raises the best streak when the current streak overtakes it", () => {
    expect(
      updateStreak({ current: 20, best: 20, lastDate: "2026-01-04" }, "2026-01-05"),
    ).toEqual({ current: 21, best: 21, lastDate: "2026-01-05" });
  });

  it("does not mutate the prior state when recording a new day", () => {
    const state: StreakState = {
      current: 2,
      best: 3,
      lastDate: "2026-01-04",
    };
    const snapshot = { ...state };

    const result = updateStreak(state, "2026-01-05");

    expect(state).toEqual(snapshot);
    expect(result).not.toBe(state);
  });

  it.each(["", "2026-1-05", "2026-02-29", "2026-01-05T00:00:00Z"])(
    "rejects invalid completion date %s",
    (today) => {
      expect(() => updateStreak(emptyStreak(), today)).toThrow(RangeError);
    },
  );

  it("rejects an invalid stored date even on an otherwise valid update", () => {
    expect(() =>
      updateStreak({ current: 1, best: 1, lastDate: "2026-02-29" }, "2026-03-01"),
    ).toThrow(RangeError);
  });

  it.each([
    { state: { current: -1, best: 1, lastDate: null }, label: "negative current" },
    {
      state: { current: 1.5, best: 2, lastDate: null },
      label: "fractional current",
    },
    { state: { current: 1, best: -1, lastDate: null }, label: "negative best" },
    { state: { current: 1, best: Number.NaN, lastDate: null }, label: "NaN best" },
    {
      state: { current: 1, best: Number.POSITIVE_INFINITY, lastDate: null },
      label: "infinite best",
    },
    { state: { current: 2, best: 1, lastDate: null }, label: "best below current" },
  ])("rejects invalid counters: $label", ({ state }) => {
    expect(() => updateStreak(state, "2026-01-05")).toThrow(RangeError);
  });

  it("rejects a consecutive-day increment beyond the safe integer range", () => {
    expect(() =>
      updateStreak(
        {
          current: Number.MAX_SAFE_INTEGER,
          best: Number.MAX_SAFE_INTEGER,
          lastDate: "2026-01-04",
        },
        "2026-01-05",
      ),
    ).toThrow(RangeError);
  });
});
