import { describe, expect, it } from "vitest";

import {
  BLITZ_ARITHMETIC_OPERATORS,
  BLITZ_ARITHMETIC_TIER_RULES,
  BLITZ_ODD_ONE_OUT_CATEGORY_TIERS,
  BLITZ_OPTION_COUNT,
  BLITZ_PATTERN_TIER_RULES,
  BLITZ_QUESTION_TYPES,
  BLITZ_SEQUENCE_TIER_RULES,
  BLITZ_TIERS,
  blitzBankItemSchema,
  blitzQuestionContentSchema,
  blitzTierMatchesDifficulty,
  recomputeAnswer,
  sequenceTermAt,
  type BlitzBankItem,
  type BlitzQuestionContent,
} from "./speed-blitz";

// `satisfies` (not an annotation) keeps each fixture's payload a precise
// member of the union, so the spreads below never produce hybrid types.
const ARITHMETIC = {
  type: "arithmetic",
  tier: 1,
  payload: {
    kind: "arithmetic",
    prompt: "احسب: 7 + 5",
    options: ["12", "11", "13", "2"],
    a: 7,
    b: 5,
    op: "+",
  },
  answer: "12",
} satisfies BlitzQuestionContent;

const SEQUENCE = {
  type: "sequence",
  tier: 1,
  payload: {
    kind: "sequence",
    prompt: "ما العدد الناقص في المتتالية؟ 2، 5، 8، ؟",
    options: ["11", "9", "10", "14"],
    rule: { kind: "arithmetic", start: 2, step: 3 },
    missingIndex: 3,
    termsCount: 4,
  },
  answer: "11",
} satisfies BlitzQuestionContent;

const ODD_ONE_OUT = {
  type: "odd_one_out",
  tier: 1,
  payload: {
    kind: "odd_one_out",
    prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
    options: ["أسد", "تفاح", "قط", "أرنب"],
    categories: ["الحيوانات", "الفواكه", "الحيوانات", "الحيوانات"],
  },
  answer: "تفاح",
} satisfies BlitzQuestionContent;

const PATTERN = {
  type: "pattern",
  tier: 1,
  payload: {
    kind: "pattern",
    prompt: "ما العنصر التالي في النمط؟ شمس، قمر، شمس، قمر، شمس",
    options: ["قمر", "نجمة", "سحاب", "مطر"],
    cycle: ["شمس", "قمر"],
    shownCount: 5,
  },
  answer: "قمر",
} satisfies BlitzQuestionContent;

function createItem(content: BlitzQuestionContent, id: string): BlitzBankItem {
  return { id, ...content };
}

describe("recomputeAnswer", () => {
  it("recomputes every arithmetic operation from the stored operands", () => {
    expect(recomputeAnswer(ARITHMETIC)).toBe("12");

    const subtraction = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 9, b: 4, op: "−" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(subtraction)).toBe("5");

    const multiplication = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 7, b: 8, op: "×" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(multiplication)).toBe("56");

    const division = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 144, b: 12, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(division)).toBe("12");
  });

  it("refuses a negative subtraction or an inexact division instead of guessing", () => {
    const negative = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 4, b: 9, op: "−" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(negative)).toBeNull();

    const inexact = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 7, b: 2, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(inexact)).toBeNull();

    const byZero = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 7, b: 0, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(byZero)).toBeNull();
  });

  it("recomputes the missing sequence term for both rule kinds", () => {
    expect(recomputeAnswer(SEQUENCE)).toBe("11");

    const geometric = {
      ...SEQUENCE,
      tier: 3,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "geometric", start: 2, ratio: 3 },
        missingIndex: 2,
        termsCount: 4,
      },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(geometric)).toBe("18");
    expect(sequenceTermAt({ kind: "arithmetic", start: 2, step: 3 }, 0)).toBe(2);
    expect(sequenceTermAt({ kind: "geometric", start: 2, ratio: 3 }, 4)).toBe(162);
  });

  it("recomputes the odd one from the category split, not the stored answer", () => {
    expect(recomputeAnswer(ODD_ONE_OUT)).toBe("تفاح");

    const lastIsOdd = {
      ...ODD_ONE_OUT,
      payload: {
        ...ODD_ONE_OUT.payload,
        options: ["أسد", "قط", "أرنب", "تفاح"],
        categories: ["الحيوانات", "الحيوانات", "الحيوانات", "الفواكه"],
      },
      answer: "تفاح",
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(lastIsOdd)).toBe("تفاح");

    const noMajority = {
      ...ODD_ONE_OUT,
      payload: {
        ...ODD_ONE_OUT.payload,
        categories: ["الحيوانات", "الفواكه", "الألوان", "المهن"],
      },
    };
    expect(recomputeAnswer(noMajority)).toBeNull();
  });

  it("recomputes the next pattern item from the cycle", () => {
    expect(recomputeAnswer(PATTERN)).toBe("قمر");

    const tripleCycle = {
      ...PATTERN,
      tier: 3,
      payload: { ...PATTERN.payload, cycle: ["فجر", "ظهر", "عشاء"], shownCount: 4 },
    } satisfies BlitzQuestionContent;
    expect(recomputeAnswer(tripleCycle)).toBe("ظهر");
  });

  it("returns null for a type/kind mismatch", () => {
    expect(recomputeAnswer({ ...ARITHMETIC, type: "sequence" })).toBeNull();
  });
});

describe("blitzQuestionContentSchema", () => {
  it("accepts all four valid shapes", () => {
    for (const content of [ARITHMETIC, SEQUENCE, ODD_ONE_OUT, PATTERN]) {
      expect(blitzQuestionContentSchema.safeParse(content).success).toBe(true);
    }
  });

  it("rejects a type that disagrees with the payload kind", () => {
    expect(
      blitzQuestionContentSchema.safeParse({ ...ARITHMETIC, type: "pattern" }).success,
    ).toBe(false);
  });

  it("rejects duplicate options and an answer outside the options", () => {
    expect(
      blitzQuestionContentSchema.safeParse({
        ...ARITHMETIC,
        payload: { ...ARITHMETIC.payload, options: ["12", "12", "13", "2"] },
      }).success,
    ).toBe(false);

    expect(
      blitzQuestionContentSchema.safeParse({ ...ARITHMETIC, answer: "99" }).success,
    ).toBe(false);
  });

  it("rejects empty texts and Arabic-Indic numerals", () => {
    expect(
      blitzQuestionContentSchema.safeParse({
        ...ARITHMETIC,
        payload: { ...ARITHMETIC.payload, prompt: "   " },
      }).success,
    ).toBe(false);

    expect(
      blitzQuestionContentSchema.safeParse({
        ...ARITHMETIC,
        payload: { ...ARITHMETIC.payload, options: ["١٢", "11", "13", "2"] },
      }).success,
    ).toBe(false);

    expect(
      blitzQuestionContentSchema.safeParse({ ...ARITHMETIC, answer: "١٢" }).success,
    ).toBe(false);
  });

  it("rejects a sequence hole outside the shown terms", () => {
    expect(
      blitzQuestionContentSchema.safeParse({
        ...SEQUENCE,
        payload: { ...SEQUENCE.payload, missingIndex: 4, termsCount: 4 },
      }).success,
    ).toBe(false);
  });

  it("rejects odd-one-out categories without a 3+1 split", () => {
    expect(
      blitzQuestionContentSchema.safeParse({
        ...ODD_ONE_OUT,
        payload: {
          ...ODD_ONE_OUT.payload,
          categories: ["الحيوانات", "الفواكه", "الألوان", "المهن"],
        },
      }).success,
    ).toBe(false);

    expect(
      blitzQuestionContentSchema.safeParse({
        ...ODD_ONE_OUT,
        payload: {
          ...ODD_ONE_OUT.payload,
          categories: ["الحيوانات", "الحيوانات", "الفواكه", "الفواكه"],
        },
      }).success,
    ).toBe(false);
  });

  it("rejects a pattern with duplicate cycle entries", () => {
    expect(
      blitzQuestionContentSchema.safeParse({
        ...PATTERN,
        payload: { ...PATTERN.payload, cycle: ["شمس", "شمس"] },
      }).success,
    ).toBe(false);
  });
});

describe("blitzBankItemSchema", () => {
  const UUID = "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401";

  it("accepts a full draft item and rejects unknown or missing fields", () => {
    const item = createItem(ARITHMETIC, UUID);
    expect(blitzBankItemSchema.safeParse(item).success).toBe(true);
    expect(blitzBankItemSchema.safeParse({ ...item, extra: true }).success).toBe(false);
    expect(
      blitzBankItemSchema.safeParse({
        type: item.type,
        tier: item.tier,
        payload: item.payload,
      }).success,
    ).toBe(false);
  });

  it("rejects a non-uuid id or an out-of-range tier", () => {
    expect(
      blitzBankItemSchema.safeParse(createItem(ARITHMETIC, "not-a-uuid")).success,
    ).toBe(false);
    expect(
      blitzBankItemSchema.safeParse({ id: UUID, ...ARITHMETIC, tier: 4 }).success,
    ).toBe(false);
  });
});

describe("blitzTierMatchesDifficulty", () => {
  it("accepts arithmetic inside its tier windows and refuses the rest", () => {
    expect(blitzTierMatchesDifficulty(ARITHMETIC)).toBe(true);

    const tierTwoMultiply = {
      ...ARITHMETIC,
      tier: 2,
      payload: { ...ARITHMETIC.payload, a: 3, b: 4, op: "×" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierTwoMultiply)).toBe(true);

    const tierTwoDivision = {
      ...tierTwoMultiply,
      payload: { ...tierTwoMultiply.payload, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierTwoDivision)).toBe(false);

    const tierOneTooLarge = {
      ...ARITHMETIC,
      payload: { ...ARITHMETIC.payload, a: 30, b: 5, op: "+" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierOneTooLarge)).toBe(false);

    const tierTwoExpandedMultiply = {
      ...ARITHMETIC,
      tier: 2,
      payload: { ...ARITHMETIC.payload, a: 14, b: 12, op: "×" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierTwoExpandedMultiply)).toBe(true);

    const tierThreeExactDivision = {
      ...ARITHMETIC,
      tier: 3,
      payload: { ...ARITHMETIC.payload, a: 380, b: 19, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeExactDivision)).toBe(true);

    const tierThreeInexactDivision = {
      ...ARITHMETIC,
      tier: 3,
      payload: { ...ARITHMETIC.payload, a: 7, b: 2, op: "÷" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeInexactDivision)).toBe(false);

    const tierThreeNegativeSubtraction = {
      ...ARITHMETIC,
      tier: 3,
      payload: { ...ARITHMETIC.payload, a: 5, b: 30, op: "−" },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeNegativeSubtraction)).toBe(false);
  });

  it("accepts sequences only for their tier's rule kinds and windows", () => {
    expect(blitzTierMatchesDifficulty(SEQUENCE)).toBe(true);

    const tierOneGeometric = {
      ...SEQUENCE,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "geometric", start: 2, ratio: 3 },
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierOneGeometric)).toBe(false);

    const tierThreeGeometric = {
      ...tierOneGeometric,
      tier: 3,
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeGeometric)).toBe(true);

    const tierOneStepTooSmall = {
      ...SEQUENCE,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "arithmetic", start: 2, step: 1 },
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierOneStepTooSmall)).toBe(false);

    const tierThreeStepTooSmall = {
      ...tierOneStepTooSmall,
      tier: 3,
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeStepTooSmall)).toBe(false);

    const tierOneDescendingRejected = {
      ...SEQUENCE,
      tier: 1,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "arithmetic", start: 18, step: -3 },
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierOneDescendingRejected)).toBe(false);

    const tierTwoDescendingValid = {
      ...SEQUENCE,
      tier: 2,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "arithmetic", start: 40, step: -7 },
        termsCount: 5,
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierTwoDescendingValid)).toBe(true);

    const tierTwoDescendingNegativeTerm = {
      ...SEQUENCE,
      tier: 2,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "arithmetic", start: 15, step: -6 },
        termsCount: 4,
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierTwoDescendingNegativeTerm)).toBe(false);

    const tierThreeRatioFour = {
      ...SEQUENCE,
      tier: 3,
      payload: {
        ...SEQUENCE.payload,
        rule: { kind: "geometric", start: 5, ratio: 4 },
        termsCount: 4,
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeRatioFour)).toBe(true);
  });

  it("requires odd-one-out categories from the question's own tier registry", () => {
    expect(blitzTierMatchesDifficulty(ODD_ONE_OUT)).toBe(true);

    const mismatchedTier = {
      ...ODD_ONE_OUT,
      payload: {
        ...ODD_ONE_OUT.payload,
        categories: ["المهن", "الفواكه", "المهن", "المهن"],
      },
    };
    expect(blitzTierMatchesDifficulty(mismatchedTier)).toBe(false);

    const unregisteredCategory = {
      ...ODD_ONE_OUT,
      payload: {
        ...ODD_ONE_OUT.payload,
        categories: ["أنواع_الطعام", "الفواكه", "أنواع_الطعام", "أنواع_الطعام"],
      },
    };
    expect(blitzTierMatchesDifficulty(unregisteredCategory)).toBe(false);

    const tierThreePair = {
      ...ODD_ONE_OUT,
      tier: 3,
      payload: {
        ...ODD_ONE_OUT.payload,
        options: ["ملعقة", "قلم", "سكين", "مقلاة"],
        categories: ["أدوات_المطبخ", "أدوات_المكتب", "أدوات_المطبخ", "أدوات_المطبخ"],
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreePair)).toBe(true);
  });

  it("bounds the pattern cycle length by tier", () => {
    expect(blitzTierMatchesDifficulty(PATTERN)).toBe(true);

    const tierOneTripleCycle = {
      ...PATTERN,
      payload: { ...PATTERN.payload, cycle: ["فجر", "ظهر", "عشاء"] },
    };
    expect(blitzTierMatchesDifficulty(tierOneTripleCycle)).toBe(false);

    const tierThreeQuadCycle = {
      ...PATTERN,
      tier: 3,
      payload: {
        ...PATTERN.payload,
        cycle: ["ربيع", "صيف", "خريف", "شتاء"],
        shownCount: 6,
      },
    } satisfies BlitzQuestionContent;
    expect(blitzTierMatchesDifficulty(tierThreeQuadCycle)).toBe(true);
  });

  it("refuses a type/kind mismatch outright", () => {
    expect(blitzTierMatchesDifficulty({ ...ARITHMETIC, type: "sequence" })).toBe(false);
  });
});

describe("pinned constants", () => {
  it("pins the four question types, three tiers, and four options", () => {
    expect([...BLITZ_QUESTION_TYPES]).toEqual([
      "arithmetic",
      "sequence",
      "odd_one_out",
      "pattern",
    ]);
    expect([...BLITZ_TIERS]).toEqual([1, 2, 3]);
    expect(BLITZ_OPTION_COUNT).toBe(4);
    expect([...BLITZ_ARITHMETIC_OPERATORS]).toEqual(["+", "−", "×", "÷"]);
  });

  it("widens the difficulty windows as the tier rises", () => {
    expect(BLITZ_ARITHMETIC_TIER_RULES[1]!.addSubRange.max).toBeLessThan(
      BLITZ_ARITHMETIC_TIER_RULES[2]!.addSubRange.max,
    );
    expect(BLITZ_ARITHMETIC_TIER_RULES[2]!.operators).toContain("×");
    expect(BLITZ_ARITHMETIC_TIER_RULES[3]!.operators).toContain("÷");
    expect(BLITZ_ARITHMETIC_TIER_RULES[3]!.addSubRange.min).toBeGreaterThan(
      BLITZ_ARITHMETIC_TIER_RULES[1]!.addSubRange.max,
    );

    expect(BLITZ_SEQUENCE_TIER_RULES[1]!.arithmeticStepRange.max).toBeLessThan(
      BLITZ_SEQUENCE_TIER_RULES[2]!.arithmeticStepRange.max,
    );
    expect(BLITZ_SEQUENCE_TIER_RULES[3]!.rules).toContain("geometric");

    expect(BLITZ_PATTERN_TIER_RULES[1]!.cycleLengthMax).toBeLessThan(
      BLITZ_PATTERN_TIER_RULES[3]!.cycleLengthMax,
    );
  });

  it("maps every registered odd-one-out category to a real tier (12+ per tier)", () => {
    const counts = { 1: 0, 2: 0, 3: 0 };
    for (const tier of Object.values(BLITZ_ODD_ONE_OUT_CATEGORY_TIERS)) {
      expect([1, 2, 3]).toContain(tier);
      counts[tier] += 1;
    }
    expect(Object.keys(BLITZ_ODD_ONE_OUT_CATEGORY_TIERS).length).toBeGreaterThanOrEqual(
      36,
    );
    expect(counts[1]).toBeGreaterThanOrEqual(12);
    expect(counts[2]).toBeGreaterThanOrEqual(12);
    expect(counts[3]).toBeGreaterThanOrEqual(12);
  });
});
