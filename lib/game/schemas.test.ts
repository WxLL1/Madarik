import { describe, expect, expectTypeOf, it } from "vitest";

import {
  dailyPayloadSchema,
  difficultySchema,
  groupSchema,
  puzzleSchema,
  type DailyPayload,
  type Difficulty,
  type Puzzle,
  type PuzzleGroup,
} from "./schemas";
import { createTestPuzzle } from "./test-fixtures";

describe("difficultySchema", () => {
  it.each([1, 2, 3, 4] as const)("accepts difficulty %i", (difficulty) => {
    expect(difficultySchema.parse(difficulty)).toBe(difficulty);
  });

  it.each([0, 5, -1, 1.5, Number.NaN, "1", null, undefined])(
    "rejects invalid difficulty %s",
    (difficulty) => {
      expect(difficultySchema.safeParse(difficulty).success).toBe(false);
    },
  );

  it("infers the exact 1–4 union", () => {
    expectTypeOf<Difficulty>().toEqualTypeOf<1 | 2 | 3 | 4>();
  });
});

describe("groupSchema", () => {
  const validGroup = {
    label: "فواكه",
    difficulty: 1,
    words: ["تفاح", "عنب", "موز", "خوخ"],
  };

  it("accepts four words and a non-empty label", () => {
    expect(groupSchema.parse(validGroup)).toEqual(validGroup);
    expectTypeOf<PuzzleGroup>().toEqualTypeOf<Puzzle["groups"][number]>();
  });

  it.each([0, 3, 5])("rejects %i words", (count) => {
    const words = Array.from({ length: count }, (_, index) => `كلمة${index}`);

    expect(groupSchema.safeParse({ ...validGroup, words }).success).toBe(false);
  });

  it.each(["", "   ", null, 4])("rejects invalid label %s", (label) => {
    expect(groupSchema.safeParse({ ...validGroup, label }).success).toBe(false);
  });

  it("rejects blank words, including text emptied by normalization", () => {
    expect(
      groupSchema.safeParse({ ...validGroup, words: ["", "عنب", "موز", "خوخ"] })
        .success,
    ).toBe(false);
    expect(
      groupSchema.safeParse({ ...validGroup, words: ["   ", "عنب", "موز", "خوخ"] })
        .success,
    ).toBe(false);
    expect(
      groupSchema.safeParse({ ...validGroup, words: ["َ", "عنب", "موز", "خوخ"] })
        .success,
    ).toBe(false);
  });

  it("does not trim or otherwise alter the original spelling", () => {
    const group = { ...validGroup, words: [" تُفَّاح ", "عنب", "موز", "خوخ"] };

    expect(groupSchema.parse(group)).toEqual(group);
  });

  it("rejects unknown group properties", () => {
    expect(groupSchema.safeParse({ ...validGroup, color: "yellow" }).success).toBe(
      false,
    );
  });

  it("accepts an optional cultural/linguistic note and rejects blank notes", () => {
    expect(
      groupSchema.parse({
        ...validGroup,
        note: "كلها كلمات من الجذر الثلاثي نفسه.",
      }).note,
    ).toBe("كلها كلمات من الجذر الثلاثي نفسه.");

    expect(groupSchema.safeParse({ ...validGroup, note: "   " }).success).toBe(
      false,
    );
  });
});

describe("puzzleSchema", () => {
  it("accepts the PRD §6 puzzle shape", () => {
    const puzzle = createTestPuzzle();

    expect(puzzleSchema.parse(puzzle)).toEqual(puzzle);
    expectTypeOf<Puzzle>().toMatchTypeOf<{
      id: string;
      type: "word_connections";
      groups: PuzzleGroup[];
    }>();
  });

  it.each(["not-a-uuid", "", 123, null])("rejects invalid id %s", (id) => {
    expect(puzzleSchema.safeParse({ ...createTestPuzzle(), id }).success).toBe(false);
  });

  it("rejects another puzzle type", () => {
    expect(
      puzzleSchema.safeParse({ ...createTestPuzzle(), type: "matrix_memory" }).success,
    ).toBe(false);
  });

  it("rejects unknown puzzle properties", () => {
    expect(
      puzzleSchema.safeParse({ ...createTestPuzzle(), status: "approved" }).success,
    ).toBe(false);
  });
});

describe("dailyPayloadSchema", () => {
  it("accepts the PRD §8 { number, payload } response", () => {
    const daily = { number: 1, payload: createTestPuzzle() };

    expect(dailyPayloadSchema.parse(daily)).toEqual(daily);
    expectTypeOf<DailyPayload>().toEqualTypeOf<{
      number: number;
      payload: Puzzle;
    }>();
  });

  it.each([0, -1, 1.5, Number.NaN, "1", null])(
    "rejects invalid puzzle number %s",
    (number) => {
      expect(
        dailyPayloadSchema.safeParse({ number, payload: createTestPuzzle() }).success,
      ).toBe(false);
    },
  );

  it("validates the complete nested puzzle", () => {
    const payload = createTestPuzzle();
    payload.groups[0].words[0] = payload.groups[0].words[1];

    expect(dailyPayloadSchema.safeParse({ number: 1, payload }).success).toBe(false);
  });

  it("rejects missing and unknown response properties", () => {
    expect(dailyPayloadSchema.safeParse({ number: 1 }).success).toBe(false);
    expect(
      dailyPayloadSchema.safeParse({
        number: 1,
        payload: createTestPuzzle(),
        date: "2026-01-01",
      }).success,
    ).toBe(false);
  });
});
