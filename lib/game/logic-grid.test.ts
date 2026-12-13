import { describe, expect, it } from "vitest";

import {
  LOGIC_CLUE_COUNT_RANGES,
  LOGIC_GRID_SIZES,
  LOGIC_XP_REWARD,
  allCluesHold,
  checkSolution,
  clueHolds,
  countDirectLogicClues,
  countSolutions,
  hasUniqueSolution,
  isPermutation,
  logicBankItemSchema,
  logicPuzzleContentSchema,
  selectDailyLogicPoolByDirectness,
  type LogicBankItem,
  type LogicContent,
  type LogicRelation,
} from "./logic-grid";

const SIZE_3_SOLUTION = [
  [0, 1, 2],
  [0, 1, 2],
];

/** Exercises all four relation kinds and is proven unique by enumeration. */
function createMixedContent(): LogicContent {
  return {
    size: 3,
    payload: {
      title: "لغز الأشخاص والمدن",
      categories: [
        { label: "الأشخاص", items: ["سارة", "ليلى", "نورة"] },
        { label: "المدن", items: ["جدة", "الرياض", "الدمام"] },
        { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة"] },
      ],
      clues: [
        {
          text: "سارة تسكن في جدة.",
          relation: { kind: "is", category: 1, item: 0, primary: 0 },
        },
        {
          text: "ليلى ليست في الدمام.",
          relation: { kind: "isNot", category: 1, item: 1, primary: 2 },
        },
        {
          text: "هواية سارة هي القراءة.",
          relation: { kind: "is", category: 2, item: 0, primary: 0 },
        },
        {
          text: "صاحبة الرياض هي صاحبة الرسم.",
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 1,
            categoryB: 2,
            itemB: 1,
          },
        },
        {
          text: "صاحبة الدمام ليست صاحبة الرسم.",
          relation: { kind: "apart", categoryA: 1, itemA: 2, categoryB: 2, itemB: 1 },
        },
      ],
    },
    solution: SIZE_3_SOLUTION,
  };
}

function createBankItem(content: LogicContent, id: string): LogicBankItem {
  return { id, ...content };
}

describe("clueHolds", () => {
  const solution = SIZE_3_SOLUTION;

  it("evaluates is and isNot against the primary mapping", () => {
    expect(
      clueHolds(
        { relation: { kind: "is", category: 1, item: 0, primary: 0 } },
        solution,
      ),
    ).toBe(true);
    expect(
      clueHolds(
        { relation: { kind: "is", category: 1, item: 0, primary: 1 } },
        solution,
      ),
    ).toBe(false);
    expect(
      clueHolds(
        { relation: { kind: "isNot", category: 1, item: 0, primary: 1 } },
        solution,
      ),
    ).toBe(true);
    expect(
      clueHolds(
        { relation: { kind: "isNot", category: 1, item: 0, primary: 0 } },
        solution,
      ),
    ).toBe(false);
  });

  it("evaluates together and apart across two non-primary categories", () => {
    expect(
      clueHolds(
        {
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 0,
            categoryB: 2,
            itemB: 0,
          },
        },
        solution,
      ),
    ).toBe(true);
    expect(
      clueHolds(
        {
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 0,
            categoryB: 2,
            itemB: 1,
          },
        },
        solution,
      ),
    ).toBe(false);
    expect(
      clueHolds(
        { relation: { kind: "apart", categoryA: 1, itemA: 0, categoryB: 2, itemB: 1 } },
        solution,
      ),
    ).toBe(true);
    expect(
      clueHolds(
        { relation: { kind: "apart", categoryA: 1, itemA: 0, categoryB: 2, itemB: 0 } },
        solution,
      ),
    ).toBe(false);
  });

  it("returns false for out-of-range relations instead of crashing", () => {
    expect(
      clueHolds(
        { relation: { kind: "is", category: 0, item: 0, primary: 0 } },
        solution,
      ),
    ).toBe(false);
    expect(
      clueHolds(
        {
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 0,
            categoryB: 1,
            itemB: 1,
          },
        },
        solution,
      ),
    ).toBe(false);
  });
});

describe("allCluesHold and checkSolution", () => {
  it("verifies every clue holds on the stored solution", () => {
    expect(checkSolution(createMixedContent())).toBe(true);
  });

  it("rejects a solution that breaks any clue", () => {
    const content = createMixedContent();
    const broken = {
      ...content,
      solution: [
        [0, 1, 2],
        [1, 0, 2],
      ] as const,
    };
    expect(checkSolution(broken)).toBe(false);
    expect(
      allCluesHold(content.payload.clues, [
        [0, 1, 2],
        [1, 0, 2],
      ]),
    ).toBe(false);
  });

  it("rejects a wrong row count or a non-permutation row", () => {
    const content = createMixedContent();
    expect(checkSolution({ ...content, solution: [[0, 1, 2]] })).toBe(false);
    expect(
      checkSolution({
        ...content,
        solution: [
          [0, 0, 2],
          [0, 1, 2],
        ],
      }),
    ).toBe(false);
  });

  it("validates permutations strictly", () => {
    expect(isPermutation([0, 1, 2], 3)).toBe(true);
    expect(isPermutation([2, 0, 1], 3)).toBe(true);
    expect(isPermutation([0, 0, 2], 3)).toBe(false);
    expect(isPermutation([0, 1, 3], 3)).toBe(false);
    expect(isPermutation([0, 1], 3)).toBe(false);
    expect(isPermutation([0.5, 1, 2], 3)).toBe(false);
  });
});

describe("countSolutions", () => {
  it("proves the mixed-relation puzzle unique", () => {
    const content = createMixedContent();
    const flat = { size: content.size, clues: content.payload.clues };
    expect(countSolutions(flat)).toBe(1);
    expect(hasUniqueSolution(flat)).toBe(true);
  });

  it("counts two solutions for an under-constrained clue set", () => {
    const content = createMixedContent();
    expect(
      countSolutions({ size: content.size, clues: content.payload.clues.slice(0, 1) }),
    ).toBe(2);
    expect(
      hasUniqueSolution({
        size: content.size,
        clues: content.payload.clues.slice(0, 1),
      }),
    ).toBe(false);
  });

  it("respects the cap", () => {
    const content = createMixedContent();
    const underConstrained = {
      size: content.size,
      clues: content.payload.clues.slice(0, 1),
    };
    expect(countSolutions(underConstrained, 1)).toBe(1);
    expect(countSolutions(underConstrained, 5)).toBe(5);
  });

  it("counts zero for contradictory clues", () => {
    const contradictory: { size: 3; clues: { relation: LogicRelation }[] } = {
      size: 3,
      clues: [
        {
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 0,
            categoryB: 2,
            itemB: 1,
          },
        },
        { relation: { kind: "is", category: 1, item: 0, primary: 0 } },
        { relation: { kind: "is", category: 2, item: 1, primary: 1 } },
      ],
    };
    expect(countSolutions(contradictory)).toBe(0);
    expect(hasUniqueSolution(contradictory)).toBe(false);
  });

  it("proves a 4×4 grid unique through the larger 24³ space", () => {
    const solution = [
      [1, 2, 3, 0],
      [1, 2, 3, 0],
      [1, 2, 3, 0],
    ];
    const clues: { relation: LogicRelation }[] = [
      { relation: { kind: "is", category: 1, item: 0, primary: 1 } },
      { relation: { kind: "is", category: 1, item: 1, primary: 2 } },
      { relation: { kind: "is", category: 1, item: 2, primary: 3 } },
      { relation: { kind: "is", category: 2, item: 0, primary: 1 } },
      { relation: { kind: "is", category: 2, item: 1, primary: 2 } },
      { relation: { kind: "is", category: 2, item: 2, primary: 3 } },
      { relation: { kind: "is", category: 3, item: 0, primary: 1 } },
      { relation: { kind: "is", category: 3, item: 1, primary: 2 } },
      { relation: { kind: "is", category: 3, item: 2, primary: 3 } },
    ];
    expect(countSolutions({ size: 4, clues })).toBe(1);

    const underConstrained = clues.slice(0, 2);
    expect(countSolutions({ size: 4, clues: underConstrained })).toBe(2);
    expect(solution.every((row) => isPermutation(row, 4))).toBe(true);
  });
});

describe("logicPuzzleContentSchema", () => {
  it("accepts valid content and rejects an unsupported size", () => {
    expect(logicPuzzleContentSchema.safeParse(createMixedContent()).success).toBe(true);
    expect(
      logicPuzzleContentSchema.safeParse({ ...createMixedContent(), size: 5 }).success,
    ).toBe(false);
  });

  it("rejects wrong category and item counts", () => {
    const content = createMixedContent();
    expect(
      logicPuzzleContentSchema.safeParse({
        ...content,
        payload: {
          ...content.payload,
          categories: content.payload.categories.slice(0, 2),
        },
      }).success,
    ).toBe(false);

    const shortItems = {
      ...content,
      payload: {
        ...content.payload,
        categories: content.payload.categories.map((category, index) =>
          index === 0 ? { ...category, items: category.items.slice(0, 2) } : category,
        ),
      },
    };
    expect(logicPuzzleContentSchema.safeParse(shortItems).success).toBe(false);
  });

  it("rejects duplicate labels and cross-category duplicate items", () => {
    const content = createMixedContent();
    const duplicateLabels = {
      ...content,
      payload: {
        ...content.payload,
        categories: content.payload.categories.map((category) => ({
          ...category,
          label: "الفئة",
        })),
      },
    };
    expect(logicPuzzleContentSchema.safeParse(duplicateLabels).success).toBe(false);

    const duplicateItems = {
      ...content,
      payload: {
        ...content.payload,
        categories: content.payload.categories.map((category, index) =>
          index === 1 ? { ...category, items: ["سارة", "الرياض", "الدمام"] } : category,
        ),
      },
    };
    expect(logicPuzzleContentSchema.safeParse(duplicateItems).success).toBe(false);
  });

  it("rejects out-of-range or degenerate relations and empty texts", () => {
    const content = createMixedContent();

    const primaryCategory = {
      ...content,
      payload: {
        ...content.payload,
        clues: [
          {
            text: "غير صالح.",
            relation: { kind: "is", category: 0, item: 0, primary: 0 },
          },
        ],
      },
    };
    expect(logicPuzzleContentSchema.safeParse(primaryCategory).success).toBe(false);

    const sameCategory = {
      ...content,
      payload: {
        ...content.payload,
        clues: [
          {
            text: "غير صالح.",
            relation: {
              kind: "together",
              categoryA: 1,
              itemA: 0,
              categoryB: 1,
              itemB: 1,
            },
          },
        ],
      },
    };
    expect(logicPuzzleContentSchema.safeParse(sameCategory).success).toBe(false);

    const emptyText = {
      ...content,
      payload: {
        ...content.payload,
        clues: content.payload.clues.map((clue, index) =>
          index === 0 ? { ...clue, text: "   " } : clue,
        ),
      },
    };
    expect(logicPuzzleContentSchema.safeParse(emptyText).success).toBe(false);
  });

  it("rejects clue counts outside the size window", () => {
    const content = createMixedContent();
    const tooFew = {
      ...content,
      payload: { ...content.payload, clues: content.payload.clues.slice(0, 2) },
    };
    expect(logicPuzzleContentSchema.safeParse(tooFew).success).toBe(false);
  });

  it("rejects duplicate clue texts", () => {
    const content = createMixedContent();
    const duplicated = {
      ...content,
      payload: {
        ...content.payload,
        clues: [
          content.payload.clues[0]!,
          {
            ...content.payload.clues[0]!,
            relation: { kind: "is", category: 1, item: 1, primary: 1 },
          },
          ...content.payload.clues.slice(1),
        ],
      },
    };
    expect(logicPuzzleContentSchema.safeParse(duplicated).success).toBe(false);
  });

  it("rejects solutions that no clue set can accept", () => {
    const content = createMixedContent();
    expect(
      logicPuzzleContentSchema.safeParse({ ...content, solution: [[0, 1, 2]] }).success,
    ).toBe(false);
    expect(
      logicPuzzleContentSchema.safeParse({
        ...content,
        solution: [
          [0, 0, 2],
          [0, 1, 2],
        ],
      }).success,
    ).toBe(false);
    expect(
      logicPuzzleContentSchema.safeParse({
        ...content,
        solution: [
          [0, 1, 2],
          [1, 0, 2],
        ],
      }).success,
    ).toBe(false);
  });
});

describe("logicBankItemSchema", () => {
  it("accepts a full draft item and rejects unknown or missing fields", () => {
    const item = createBankItem(
      createMixedContent(),
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de431",
    );
    expect(logicBankItemSchema.safeParse(item).success).toBe(true);
    expect(logicBankItemSchema.safeParse({ ...item, extra: true }).success).toBe(false);
    expect(
      logicBankItemSchema.safeParse({
        size: item.size,
        payload: item.payload,
        solution: item.solution,
      }).success,
    ).toBe(false);
  });
});

describe("pinned constants", () => {
  it("pins the per-size XP reward (PRD §5.7)", () => {
    expect(LOGIC_XP_REWARD[3]).toBe(50);
    expect(LOGIC_XP_REWARD[4]).toBe(90);
  });

  it("bounds clue windows sanely", () => {
    for (const size of LOGIC_GRID_SIZES) {
      const range = LOGIC_CLUE_COUNT_RANGES[size]!;
      expect(range.min).toBe(size);
      expect(range.max).toBe(size * size);
      expect(range.min).toBeLessThanOrEqual(range.max);
    }
  });
});

describe("daily directness candidate selection", () => {
  it("counts direct 'is' clues accurately", () => {
    const mixed = createMixedContent();
    expect(countDirectLogicClues(mixed.payload.clues)).toBe(2);
  });

  it("partitions 3x3 candidates by directness descending with id tiebreak", () => {
    const rows = [
      { id: 10, directClues: 1 },
      { id: 5, directClues: 3 },
      { id: 8, directClues: 3 },
      { id: 12, directClues: 2 },
    ];
    expect(selectDailyLogicPoolByDirectness(rows, 3, "easy")).toEqual([
      { id: 5, directClues: 3 },
      { id: 8, directClues: 3 },
    ]);
    expect(selectDailyLogicPoolByDirectness(rows, 3, "medium")).toEqual([
      { id: 12, directClues: 2 },
      { id: 10, directClues: 1 },
    ]);
    expect(selectDailyLogicPoolByDirectness(rows, 4, "hard")).toEqual(rows);
  });
});
