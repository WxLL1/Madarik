import { describe, expect, it } from "vitest";

import { buildDailyShareText, buildEmojiGrid, DIFFICULTY_EMOJI } from "./share";
import type { DailyShareInput, ShareDifficulty } from "./share";

const baseShare: DailyShareInput = {
  puzzleNumber: 1,
  guesses: [],
  mistakes: 0,
  timeMs: 0,
  siteUrl: "madarik.example",
};

describe("buildEmojiGrid", () => {
  it("locks the four difficulty levels to the PRD emoji", () => {
    expect(DIFFICULTY_EMOJI).toEqual({
      1: "🟨",
      2: "🟩",
      3: "🟦",
      4: "🟪",
    });
    expect(buildEmojiGrid([[1, 2, 3, 4]])).toBe("🟨🟩🟦🟪");
  });

  it("preserves guess order and picked-tile order without spaces or sorting", () => {
    expect(
      buildEmojiGrid([
        [4, 1, 3, 2],
        [2, 2, 1, 4],
        [3, 1, 1, 1],
      ]),
    ).toBe("🟪🟨🟦🟩\n🟩🟩🟨🟪\n🟦🟨🟨🟨");
  });

  it("returns no rows for no guesses", () => {
    expect(buildEmojiGrid([])).toBe("");
  });

  it("does not mutate frozen guesses", () => {
    const guesses = Object.freeze([
      Object.freeze([1, 2, 3, 4] as const),
      Object.freeze([4, 3, 2, 1] as const),
    ]);

    expect(buildEmojiGrid(guesses)).toBe("🟨🟩🟦🟪\n🟪🟦🟩🟨");
    expect(guesses).toEqual([
      [1, 2, 3, 4],
      [4, 3, 2, 1],
    ]);
  });

  it.each([0, 5, -1, 1.5, Number.NaN])(
    "rejects invalid difficulty %s instead of emitting an undefined square",
    (difficulty) => {
      expect(() => buildEmojiGrid([[difficulty as ShareDifficulty]])).toThrow(
        RangeError,
      );
    },
  );
});

describe("buildDailyShareText", () => {
  it("matches the complete PRD example byte for byte", () => {
    const result = buildDailyShareText({
      puzzleNumber: 12,
      guesses: [
        [1, 1, 2, 3],
        [1, 1, 1, 1],
        [2, 2, 2, 2],
        [3, 3, 3, 3],
        [4, 4, 4, 4],
      ],
      mistakes: 1,
      timeMs: 134_000,
      siteUrl: "madarik.example",
    });

    expect(result).toBe(
      "\u200Fمدارك #12\n" +
        "🟨🟨🟩🟦\n" +
        "🟨🟨🟨🟨\n" +
        "🟩🟩🟩🟩\n" +
        "🟦🟦🟦🟦\n" +
        "🟪🟪🟪🟪\n" +
        "❌ 1 | ⏱ 2:14\n" +
        "madarik.example",
    );
    expect(result.codePointAt(0)).toBe(0x200f);
    expect(result.indexOf("\u200F")).toBe(result.lastIndexOf("\u200F"));
    expect(result).not.toContain("\r");
    expect(result.endsWith("\n")).toBe(false);
  });

  it("formats a loss with its guess rows, four mistakes, and no invented status line", () => {
    const result = buildDailyShareText({
      puzzleNumber: 13,
      guesses: [
        [1, 2, 3, 4],
        [1, 1, 2, 3],
        [2, 2, 3, 4],
        [3, 3, 4, 1],
      ],
      mistakes: 4,
      timeMs: 65_000,
      siteUrl: "madarik.example",
    });

    expect(result).toBe(
      "\u200Fمدارك #13\n" +
        "🟨🟩🟦🟪\n" +
        "🟨🟨🟩🟦\n" +
        "🟩🟩🟦🟪\n" +
        "🟦🟦🟪🟨\n" +
        "❌ 4 | ⏱ 1:05\n" +
        "madarik.example",
    );
  });

  it("omits the grid entirely when there are no guesses", () => {
    expect(buildDailyShareText(baseShare)).toBe(
      "\u200Fمدارك #1\n❌ 0 | ⏱ 0:00\nmadarik.example",
    );
  });

  it.each([
    { timeMs: 0, expected: "0:00" },
    { timeMs: 999, expected: "0:00" },
    { timeMs: 1_000, expected: "0:01" },
    { timeMs: 59_999, expected: "0:59" },
    { timeMs: 60_000, expected: "1:00" },
    { timeMs: 61_999, expected: "1:01" },
    { timeMs: 134_999, expected: "2:14" },
    { timeMs: 3_599_999, expected: "59:59" },
    { timeMs: 3_600_000, expected: "60:00" },
    { timeMs: 3_661_000, expected: "61:01" },
  ])("formats $timeMs ms as m:ss ($expected)", ({ timeMs, expected }) => {
    const result = buildDailyShareText({ ...baseShare, timeMs });

    expect(result.split("\n")[1]).toBe(`❌ 0 | ⏱ ${expected}`);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects invalid elapsed time %s",
    (timeMs) => {
      expect(() => buildDailyShareText({ ...baseShare, timeMs })).toThrow(RangeError);
    },
  );
});
