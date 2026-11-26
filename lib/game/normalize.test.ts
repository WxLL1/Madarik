import { describe, expect, it } from "vitest";

import { normalizeArabic } from "./normalize";

describe("normalizeArabic", () => {
  describe("tashkeel removal (PRD §6)", () => {
    it.each([
      { name: "fathatan", mark: "\u064B" },
      { name: "dammatan", mark: "\u064C" },
      { name: "kasratan", mark: "\u064D" },
      { name: "fatha", mark: "\u064E" },
      { name: "damma", mark: "\u064F" },
      { name: "kasra", mark: "\u0650" },
      { name: "shadda", mark: "\u0651" },
      { name: "sukun", mark: "\u0652" },
      { name: "superscript alef", mark: "\u0670" },
    ])("removes $name", ({ mark }) => {
      expect(normalizeArabic(`ك${mark}تب`)).toBe("كتب");
    });

    it("removes mixed tashkeel throughout a word", () => {
      expect(normalizeArabic("مَدْرَسَةٌ")).toBe("مدرسه");
    });
  });

  it.each([
    ["أ", "ا"],
    ["إ", "ا"],
    ["آ", "ا"],
  ])("normalizes %s to ا", (input, expected) => {
    expect(normalizeArabic(input)).toBe(expected);
    expect(normalizeArabic(`ب${input}ب`)).toBe(`ب${expected}ب`);
  });

  it("normalizes alef maqsura to yeh", () => {
    expect(normalizeArabic("على")).toBe("علي");
  });

  it("normalizes teh marbuta to heh", () => {
    expect(normalizeArabic("مدرسة")).toBe("مدرسه");
  });

  it("trims surrounding whitespace without changing internal whitespace", () => {
    expect(normalizeArabic(" \t\n  كلمة  واحدة  \r\n")).toBe("كلمه  واحده");
    expect(normalizeArabic("\u00a0كلمة\u00a0")).toBe("كلمه");
  });

  it("returns an empty string for empty or whitespace-only input", () => {
    expect(normalizeArabic("")).toBe("");
    expect(normalizeArabic(" \t\n")).toBe("");
  });

  it("applies all and only the allowed transforms together", () => {
    expect(normalizeArabic("  أَبْوَابٌ على مدرسة  ")).toBe("ابواب علي مدرسه");
  });

  it("is idempotent", () => {
    const once = normalizeArabic("  إِلَى مَدْرَسَةٌ  ");

    expect(normalizeArabic(once)).toBe(once);
  });

  describe("does not add transforms beyond PRD §6", () => {
    it.each([
      { name: "tatweel", input: "مــــد" },
      { name: "yeh", input: "علي" },
      { name: "heh", input: "مدرسه" },
      { name: "waw with hamza", input: "مؤمن" },
      { name: "yeh with hamza", input: "سئل" },
      { name: "hamza", input: "ء" },
      { name: "alef wasla", input: "ٱ" },
      { name: "zero-width non-joiner", input: "می\u200Cروم" },
      { name: "Latin uppercase", input: "Word" },
      { name: "Arabic-Indic digits", input: "١٢٣" },
    ])("preserves $name", ({ input }) => {
      expect(normalizeArabic(input)).toBe(input);
    });

    it("preserves diacritics outside the two specified ranges", () => {
      const preservedMarks = "\u0653\u0654\u0655\u0656\u0657\u0658";

      expect(normalizeArabic(`ا${preservedMarks}`)).toBe(`ا${preservedMarks}`);
    });

    it("does not perform Unicode compatibility or canonical normalization", () => {
      expect(normalizeArabic("ا\u0653")).toBe("ا\u0653");
      expect(normalizeArabic("ﻻ")).toBe("ﻻ");
    });
  });
});
