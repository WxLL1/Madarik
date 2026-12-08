import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  formatArabicConflictingCells,
  formatArabicCount,
  formatArabicCountParts,
  formatArabicDays,
  formatArabicEmptyCells,
  formatArabicOrdinalFeminine,
  formatArabicRemainingMatches,
  formatArabicRemainingSessions,
  formatArabicRemainingSolves,
  formatArabicSteps,
  splitArabicBidiTokens,
} from "./arabic-format";

describe("Arabic count pluralization (تَمييز العدد)", () => {
  it("formats day counts across singular, dual, few, many, and 100+ boundaries", () => {
    expect(formatArabicDays(0)).toBe("0 أيام");
    expect(formatArabicDays(1)).toBe("يوم واحد");
    expect(formatArabicDays(2)).toBe("يومان");
    expect(formatArabicDays(2, { oblique: true })).toBe("يومين");
    expect(formatArabicDays(3)).toBe("3 أيام");
    expect(formatArabicDays(7)).toBe("7 أيام");
    expect(formatArabicDays(10)).toBe("10 أيام");
    expect(formatArabicDays(11)).toBe("11 يومًا");
    expect(formatArabicDays(14)).toBe("14 يومًا");
    expect(formatArabicDays(30)).toBe("30 يومًا");
    expect(formatArabicDays(99)).toBe("99 يومًا");
    expect(formatArabicDays(100)).toBe("100 يوم");
    expect(formatArabicDays(101)).toBe("101 يوم");
    expect(formatArabicDays(102)).toBe("102 يوم");
    expect(formatArabicDays(103)).toBe("103 أيام");
    expect(formatArabicDays(114)).toBe("114 يومًا");
  });

  it("formats conflicting cells and empty cells with feminine agreement", () => {
    expect(formatArabicConflictingCells(1)).toBe("خلية متعارضة واحدة");
    expect(formatArabicConflictingCells(2)).toBe("خليتان متعارضتان");
    expect(formatArabicConflictingCells(4)).toBe("4 خلايا متعارضة");
    expect(formatArabicConflictingCells(12)).toBe("12 خليةً متعارضةً");

    expect(formatArabicEmptyCells(1)).toBe("خانة فارغة واحدة");
    expect(formatArabicEmptyCells(2)).toBe("خانتان فارغتان");
    expect(formatArabicEmptyCells(5)).toBe("5 خانات فارغة");
    expect(formatArabicEmptyCells(14)).toBe("14 خانةً فارغةً");
    expect(formatArabicEmptyCells(100)).toBe("100 خانة فارغة");
  });

  it("formats remaining Logic Grid matches, Sudoku solves, and N-Back sessions", () => {
    expect(formatArabicRemainingMatches(0)).toBe("ارتباط واحد");
    expect(formatArabicRemainingMatches(1)).toBe("ارتباط واحد");
    expect(formatArabicRemainingMatches(2)).toBe("ارتباطان");
    expect(formatArabicRemainingMatches(3)).toBe("3 ارتباطات");
    expect(formatArabicRemainingMatches(11)).toBe("11 ارتباطًا");

    expect(formatArabicRemainingSolves(1)).toBe("حلّ واحد");
    expect(formatArabicRemainingSolves(2)).toBe("حلّان");
    expect(formatArabicRemainingSolves(3)).toBe("3 حلول");
    expect(formatArabicRemainingSolves(11)).toBe("11 حلًّا");

    expect(formatArabicRemainingSessions(1)).toBe("جلسة واحدة");
    expect(formatArabicRemainingSessions(2)).toBe("جلستان");
    expect(formatArabicRemainingSessions(3)).toBe("3 جلسات");
    expect(formatArabicRemainingSessions(11)).toBe("11 جلسةً");
  });

  it("formats N-Back dual and plural steps in prepositional contexts", () => {
    expect(formatArabicSteps(1, { oblique: true })).toBe("خطوة واحدة");
    expect(formatArabicSteps(2, { oblique: true })).toBe("خطوتين");
    expect(formatArabicSteps(3, { oblique: true })).toBe("3 خطوات");
    expect(formatArabicSteps(12)).toBe("12 خطوةً");
  });

  it("returns structured parts for bidi isolation and handles invalid/negative numbers safely", () => {
    expect(formatArabicCountParts(1, "day")).toEqual({
      numberText: null,
      label: "يوم واحد",
    });
    expect(formatArabicCountParts(2, "day")).toEqual({
      numberText: null,
      label: "يومان",
    });
    expect(formatArabicCountParts(14, "day")).toEqual({
      numberText: "14",
      label: "يومًا",
    });
    expect(formatArabicCount(-3, "day")).toBe("0 أيام");
    expect(formatArabicCount(Number.NaN, "day")).toBe("0 أيام");
  });

  it("formats feminine Arabic ordinals cleanly", () => {
    expect(formatArabicOrdinalFeminine(1)).toBe("الأولى");
    expect(formatArabicOrdinalFeminine(3)).toBe("الثالثة");
    expect(formatArabicOrdinalFeminine(15)).toBe("15");
  });
});

describe("splitArabicBidiTokens", () => {
  it("isolates mixed numbers, time ranges, and Latin tokens", () => {
    expect(splitArabicBidiTokens("صل 16 كلمة في أربع مجموعات.")).toEqual([
      { text: "صل ", bidi: false },
      { text: "16", bidi: true },
      { text: " كلمة في أربع مجموعات.", bidi: false },
    ]);

    expect(
      splitArabicBidiTokens("الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض."),
    ).toEqual([
      { text: "الأسبوع من الأحد ", bidi: false },
      { text: "00:00", bidi: true },
      { text: " إلى السبت ", bidi: false },
      { text: "24:00", bidi: true },
      { text: " بتوقيت الرياض.", bidi: false },
    ]);
  });

  it("keeps lib/arabic-format.ts free of React or Next imports", () => {
    const modulePath = join(
      fileURLToPath(new URL(".", import.meta.url)),
      "arabic-format.ts",
    );
    const source = readFileSync(modulePath, "utf8");
    expect(source).not.toMatch(/from\s+["'](?:react|react-dom|next)/);
  });
});
