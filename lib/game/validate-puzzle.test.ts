import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { puzzleSchema } from "./schemas";
import { createTestPuzzle } from "./test-fixtures";
import { validatePuzzle } from "./validate-puzzle";

describe("validatePuzzle", () => {
  it("accepts exactly 16 unique words in four groups of four", () => {
    const puzzle = createTestPuzzle();

    expect(validatePuzzle(puzzle)).toEqual(puzzle);
    expect(puzzle.groups).toHaveLength(4);
    expect(puzzle.groups.every((group) => group.words.length === 4)).toBe(true);
    expect(new Set(puzzle.groups.flatMap((group) => group.words)).size).toBe(16);
  });

  it.each([null, undefined, "puzzle", 42, []])(
    "rejects malformed input %s",
    (input) => {
      expect(() => validatePuzzle(input)).toThrow(ZodError);
    },
  );

  it.each([0, 1, 3, 5])("rejects %i groups", (count) => {
    const puzzle = createTestPuzzle();
    const groups = Array.from(
      { length: count },
      (_, index) => puzzle.groups[index % puzzle.groups.length],
    );

    expect(() => validatePuzzle({ ...puzzle, groups })).toThrow(ZodError);
  });

  it.each([0, 1, 3, 5])("rejects a group with %i words", (count) => {
    const puzzle = createTestPuzzle();
    const extras = ["زيتون", "برتقال", "مانجو", "كمثرى", "كرز"];
    puzzle.groups[0].words = Array.from({ length: count }, (_, index) => extras[index]);

    expect(() => validatePuzzle(puzzle)).toThrow(ZodError);
  });

  it("rejects an exact duplicate within one group", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[1] = puzzle.groups[0].words[0];

    expect(() => validatePuzzle(puzzle)).toThrow(ZodError);
  });

  it("rejects the same word in two groups", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[2].words[0] = puzzle.groups[0].words[0];

    expect(() => validatePuzzle(puzzle)).toThrow(ZodError);
  });

  it("rejects a normalized duplicate within one group", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[0] = "مدرسة";
    puzzle.groups[0].words[1] = "مدرسه";

    expect(() => validatePuzzle(puzzle)).toThrow(ZodError);
  });

  it.each([
    { rule: "surrounding whitespace", first: "كلمة", second: "  كلمة\n" },
    { rule: "alef with hamza above", first: "ابر", second: "أبر" },
    { rule: "alef with hamza below", first: "ابر", second: "إبر" },
    { rule: "alef with madda", first: "ابر", second: "آبر" },
    { rule: "alef maqsura", first: "علي", second: "على" },
    { rule: "teh marbuta", first: "مدرسه", second: "مدرسة" },
    { rule: "tashkeel", first: "محمد", second: "مُحَمَّد" },
    { rule: "superscript alef", first: "كتاب", second: "كتٰاب" },
  ])("rejects cross-group duplicates after $rule", ({ first, second }) => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[0] = first;
    puzzle.groups[1].words[0] = second;

    expect(() => validatePuzzle(puzzle)).toThrow(ZodError);
  });

  it("reports the later duplicate's exact group and word path", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[2] = "على";
    puzzle.groups[3].words[1] = "علي";

    const result = puzzleSchema.safeParse(puzzle);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: ["groups", 3, "words", 1] }),
        ]),
      );
    }
  });

  it("reports every repeated occurrence rather than stopping at the first", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[0] = "قلم";
    puzzle.groups[1].words[0] = " قلم";
    puzzle.groups[2].words[0] = "قلم";

    const result = puzzleSchema.safeParse(puzzle);

    expect(result.success).toBe(false);
    if (!result.success) {
      const duplicatePaths = result.error.issues
        .filter((issue) => issue.code === "custom")
        .map((issue) => issue.path);
      expect(duplicatePaths).toEqual([
        ["groups", 1, "words", 0],
        ["groups", 2, "words", 0],
      ]);
    }
  });

  it("does not apply forbidden extra normalization during duplicate checks", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[0] = "ا";
    puzzle.groups[1].words[0] = "ا\u0653";
    puzzle.groups[2].words[0] = "مد";
    puzzle.groups[3].words[0] = "مــد";

    expect(validatePuzzle(puzzle)).toEqual(puzzle);
  });

  it("keeps the original, unnormalized payload unchanged", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups[0].words[0] = "  شَمْس  ";
    const snapshot = structuredClone(puzzle);

    const validated = validatePuzzle(puzzle);

    expect(validated).toEqual(snapshot);
    expect(validated.groups[0].words[0]).toBe("  شَمْس  ");
    expect(puzzle).toEqual(snapshot);
  });

  it("leaves difficulty ordering and repetition to human review (PRD §6)", () => {
    const puzzle = createTestPuzzle();
    puzzle.groups = puzzle.groups.map((group) => ({ ...group, difficulty: 1 }));

    expect(validatePuzzle(puzzle)).toEqual(puzzle);
  });
});
