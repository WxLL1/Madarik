import { describe, expect, it } from "vitest";

import { buildDailyStagePlan } from "./daily-bundle";
import {
  buildDailyShareText,
  buildEmojiGrid,
  buildGameShareUrl,
  buildLogicGridShareText,
  buildMatrixShareText,
  buildNBackShareText,
  buildRankMilestoneShareText,
  buildReverseRecallShareText,
  buildRootsShareText,
  buildSpeedBlitzShareText,
  buildSudokuShareText,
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

const SITE_URL = "https://madarik.app";

describe("buildGameShareUrl", () => {
  it("appends utm_source=share to HTTPS deep game links without trailing slashes", () => {
    expect(buildGameShareUrl("https://madarik.app/", "/daily")).toBe(
      "https://madarik.app/daily?utm_source=share",
    );
    expect(buildGameShareUrl(SITE_URL, "/speed-blitz")).toBe(
      "https://madarik.app/speed-blitz?utm_source=share",
    );
    expect(buildGameShareUrl(SITE_URL, "/")).toBe(
      "https://madarik.app/?utm_source=share",
    );
  });

  it("supports host-only inputs for tests", () => {
    expect(buildGameShareUrl("madarik.example", "/n-back")).toBe(
      "madarik.example/n-back?utm_source=share",
    );
  });
});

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
  it("prefixes every single line (including N-Back) with RLM and emits deep daily attribution link", () => {
    const result = buildDailyShareText({
      puzzleNumber: 12,
      stages: sampleStages,
      timeMs: 255_000,
      siteUrl: SITE_URL,
    });

    const lines = result.split("\n");
    expect(lines).toHaveLength(9);
    expect(lines.every((line) => line.startsWith("\u200F"))).toBe(true);
    expect(lines[0]).toBe("\u200Fمدارك #12 — 5/6");
    expect(
      lines[1]!.startsWith(
        `\u200F${DAILY_STAGE_DIFFICULTY_EMOJI[sampleStages[0]!.difficulty]}`,
      ),
    ).toBe(true);
    expect(lines.some((line) => /^\u200F.+\bN-Back\b/.test(line))).toBe(true);
    expect(lines[4]!.endsWith("❌")).toBe(true);
    expect(lines[7]).toBe("\u200F⏱ 4:15");
    expect(lines[8]).toBe("\u200Fhttps://madarik.app/daily?utm_source=share");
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
          siteUrl: SITE_URL,
        }),
      ).toThrow(RangeError);
    },
  );
});

describe("buildWordConnectionsShareText", () => {
  it("formats a standalone Word Connections run with RLM on every line and attribution URL", () => {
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
      siteUrl: SITE_URL,
    });

    expect(result).toBe(
      "\u200Fمدارك — الربط اللغوي\n" +
        "\u200F🟨🟨🟩🟦\n" +
        "\u200F🟨🟨🟨🟨\n" +
        "\u200F🟩🟩🟩🟩\n" +
        "\u200F🟦🟦🟦🟦\n" +
        "\u200F🟪🟪🟪🟪\n" +
        "\u200F❌ 1 | ⏱ 2:14\n" +
        "\u200Fhttps://madarik.app/word-connections?utm_source=share",
    );
  });
});

describe("Phase 2 standalone and rank share builders", () => {
  it("builds spoiler-free Speed Blitz share card", () => {
    const text = buildSpeedBlitzShareText({
      score: 28,
      maxCombo: 9,
      accuracy: 92,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — التحدّي السريع ⚡\n" +
        "\u200Fالنقاط: 28 | أعلى كومبو: 9 | الدقّة: 92%\n" +
        "\u200Fhttps://madarik.app/speed-blitz?utm_source=share",
    );
  });

  it("builds spoiler-free Sudoku share card", () => {
    const text = buildSudokuShareText({
      size: 6,
      timeMs: 125_000,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — سودوكو\n" +
        "\u200Fالشبكة: 6×6 | ⏱ 2:05\n" +
        "\u200Fhttps://madarik.app/sudoku?utm_source=share",
    );
  });

  it("builds spoiler-free Logic Grid share card", () => {
    const text = buildLogicGridShareText({
      title: "سفر الأصدقاء",
      size: 4,
      timeMs: 192_000,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — الألغاز المنطقية\n" +
        "\u200F«سفر الأصدقاء» (4×4) | ⏱ 3:12\n" +
        "\u200Fhttps://madarik.app/logic-grid?utm_source=share",
    );
  });

  it("builds spoiler-free Matrix share card", () => {
    const text = buildMatrixShareText({
      bestLevel: 11,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — ذاكرة المصفوفة\n" +
        "\u200Fأفضل مستوى: 11\n" +
        "\u200Fhttps://madarik.app/matrix?utm_source=share",
    );
  });

  it("builds spoiler-free N-Back share card with RLM on every line", () => {
    const text = buildNBackShareText({
      level: 3,
      accuracy: 87.5,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — N-Back\n" +
        "\u200Fالمستوى: 3-Back | الدقّة: 87.5%\n" +
        "\u200Fhttps://madarik.app/n-back?utm_source=share",
    );
  });

  it("builds spoiler-free Reverse Recall share card using Arabic count grammar", () => {
    const text = buildReverseRecallShareText({
      bestLength: 7,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — الاستدعاء العكسي\n" +
        "\u200Fأطول تسلسل: 7 أرقام\n" +
        "\u200Fhttps://madarik.app/reverse-recall?utm_source=share",
    );
  });

  it("builds rank milestone share card for /profile", () => {
    const text = buildRankMilestoneShareText({
      rankName: "حاذق",
      totalXp: 2450,
      siteUrl: SITE_URL,
    });

    expect(text).toBe(
      "\u200Fمدارك — رتبة جديدة\n" +
        "\u200Fالرتبة: حاذق | نقاط الخبرة: 2450\n" +
        "\u200Fhttps://madarik.app/?utm_source=share",
    );
  });

  it("rejects out-of-range metrics", () => {
    expect(() =>
      buildSpeedBlitzShareText({
        score: -1,
        maxCombo: 0,
        accuracy: 50,
        siteUrl: SITE_URL,
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildNBackShareText({ level: 2, accuracy: 101, siteUrl: SITE_URL }),
    ).toThrow(RangeError);
    expect(() => buildMatrixShareText({ bestLevel: 0, siteUrl: SITE_URL })).toThrow(
      RangeError,
    );
    expect(() =>
      buildReverseRecallShareText({ bestLength: 0, siteUrl: SITE_URL }),
    ).toThrow(RangeError);
    expect(() =>
      buildLogicGridShareText({
        title: "   ",
        size: 3,
        timeMs: 10_000,
        siteUrl: SITE_URL,
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildRankMilestoneShareText({
        rankName: "",
        totalXp: 100,
        siteUrl: SITE_URL,
      }),
    ).toThrow(RangeError);
  });

  it("builds a spoiler-free share summary for Roots & Derivation", () => {
    const share = buildRootsShareText({
      stagesPassed: 2,
      correctDerivations: 12,
      mistakes: 3,
      siteUrl: SITE_URL,
    });
    expect(share).toContain("شبكة الجذور 2/3");
    expect(share).toContain("🟩🟩🟥");
    expect(share).toContain("12/15");
    expect(share).toContain("https://madarik.app/roots?utm_source=share");
  });
});
