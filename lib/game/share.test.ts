import { describe, expect, it } from "vitest";

import { buildDailyStagePlan } from "./daily-bundle";
import {
  buildDailyShareText,
  buildEmojiGrid,
  buildWordConnectionsShareText,
  DAILY_STAGE_DIFFICULTY_EMOJI,
  DIFFICULTY_EMOJI,
} from "./share";
import type { ShareDifficulty } from "./share";

const sampleStages = buildDailyStagePlan("2026-12-01").map((slot, index) => ({
  game: slot.game,
  difficulty: slot.difficulty,
  passed: index !== 3,
}));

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
  it("formats the 6-stage daily bundle summary with RLM prefix and no spoilers", () => {
    const result = buildDailyShareText({
      puzzleNumber: 12,
      stages: sampleStages,
      timeMs: 255_000,
      siteUrl: "madarik.example",
    });

    const lines = result.split("\n");
    expect(lines).toHaveLength(9);
    expect(lines[0]).toBe("\u200Fمدارك #12 — 5/6");
    expect(result.codePointAt(0)).toBe(0x200f);
    expect(result.indexOf("\u200F")).toBe(result.lastIndexOf("\u200F"));
    expect(lines[1]!.startsWith(DAILY_STAGE_DIFFICULTY_EMOJI[sampleStages[0]!.difficulty])).toBe(
      true,
    );
    expect(lines[4]!.endsWith("❌")).toBe(true);
    expect(lines[7]).toBe("⏱ 4:15");
    expect(lines[8]).toBe("madarik.example");
    expect(result).not.toContain("\r");
    expect(result.endsWith("\n")).toBe(false);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects invalid elapsed time %s",
    (timeMs) => {
      expect(() =>
        buildDailyShareText({
          puzzleNumber: 1,
          stages: sampleStages,
          timeMs,
          siteUrl: "madarik.example",
        }),
      ).toThrow(RangeError);
    },
  );
});

describe("buildWordConnectionsShareText", () => {
  it("formats a standalone Word Connections run with RLM prefix", () => {
    const result = buildWordConnectionsShareText({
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
      "\u200Fمدارك — الربط اللغوي\n" +
        "🟨🟨🟩🟦\n" +
        "🟨🟨🟨🟨\n" +
        "🟩🟩🟩🟩\n" +
        "🟦🟦🟦🟦\n" +
        "🟪🟪🟪🟪\n" +
        "❌ 1 | ⏱ 2:14\n" +
        "madarik.example",
    );
  });
});
