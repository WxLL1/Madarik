// Speed Blitz question bank content (PRD §5.16, §6): the four question types
// with a fixed answer format, machine metadata that lets a validation script
// recompute every answer independently (no trusted author answer), and the
// per-tier difficulty windows the script verifies tier labels against.
//
// Scoring, the combo, the tier ladder, the 90-second window, and week_start
// live in lib/progression/speed-blitz.ts (P2.1) — this module owns the bank
// question layer only. Every question is multiple-choice: `answer` is the
// exact text of the correct option, because record_blitz_answer compares the
// posted string byte-for-byte against blitz_questions.answer.

import { z } from "zod";

export type BlitzQuestionTier = 1 | 2 | 3;

export const BLITZ_TIERS = [1, 2, 3] as const;

export const BLITZ_QUESTION_TYPES = [
  "arithmetic",
  "sequence",
  "odd_one_out",
  "pattern",
] as const;

export type BlitzQuestionType = (typeof BLITZ_QUESTION_TYPES)[number];

/** Every question shows exactly four choices. */
export const BLITZ_OPTION_COUNT = 4;

const nonEmptyTextSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Must not be empty");

/**
 * Option texts and answers are compared byte-for-byte by the database, so the
 * contract pins the display form directly: no surrounding blanks and Western
 * digits only (the arabic-rtl rule for every surfaced number).
 */
export const optionTextSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Must not be empty")
  .refine(
    (value) => !/[\u0660-\u0669]/.test(value),
    "Must use Western digits 0-9, never Arabic-Indic numerals",
  )
  .refine((value) => value.length <= 60, "Must stay within 60 characters");

/** Display glyphs for the arithmetic operators (proper −, ×, ÷ signs). */
export const BLITZ_ARITHMETIC_OPERATORS = ["+", "−", "×", "÷"] as const;

export type ArithmeticOperator = (typeof BLITZ_ARITHMETIC_OPERATORS)[number];

export const blitzArithmeticPayloadSchema = z.strictObject({
  kind: z.literal("arithmetic"),
  prompt: nonEmptyTextSchema,
  options: z.array(optionTextSchema).length(BLITZ_OPTION_COUNT),
  a: z.number().int(),
  b: z.number().int(),
  op: z.enum(BLITZ_ARITHMETIC_OPERATORS),
});

export const blitzSequenceRuleSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("arithmetic"),
    start: z.number().int(),
    step: z.number().int(),
  }),
  z.strictObject({
    kind: z.literal("geometric"),
    start: z.number().int().positive(),
    ratio: z.number().int().min(2),
  }),
]);

export const blitzSequencePayloadSchema = z.strictObject({
  kind: z.literal("sequence"),
  prompt: nonEmptyTextSchema,
  options: z.array(optionTextSchema).length(BLITZ_OPTION_COUNT),
  rule: blitzSequenceRuleSchema,
  /** Zero-based position of the «؟» hole inside the shown terms. */
  missingIndex: z.number().int().min(0),
  /** How many terms the prompt shows, hole included. */
  termsCount: z.number().int().min(4).max(7),
});

export const blitzOddOneOutPayloadSchema = z.strictObject({
  kind: z.literal("odd_one_out"),
  prompt: nonEmptyTextSchema,
  options: z.array(optionTextSchema).length(BLITZ_OPTION_COUNT),
  /**
   * Machine category per option (never displayed): exactly one option sits in
   * a category of its own while the other three share one category — the
   * checker recomputes the odd one from these, never from the stored answer.
   */
  categories: z.array(nonEmptyTextSchema).length(BLITZ_OPTION_COUNT),
});

export const blitzPatternPayloadSchema = z.strictObject({
  kind: z.literal("pattern"),
  prompt: nonEmptyTextSchema,
  options: z.array(optionTextSchema).length(BLITZ_OPTION_COUNT),
  /** The repeating cycle of items; entries must be distinct. */
  cycle: z.array(optionTextSchema).min(2).max(4),
  /** How many cycle items the prompt shows before the «؟». */
  shownCount: z.number().int().min(4).max(8),
});

export const blitzPayloadSchema = z.discriminatedUnion("kind", [
  blitzArithmeticPayloadSchema,
  blitzSequencePayloadSchema,
  blitzOddOneOutPayloadSchema,
  blitzPatternPayloadSchema,
]);

export type BlitzPayload = z.infer<typeof blitzPayloadSchema>;

export interface BlitzQuestionContent {
  readonly type: BlitzQuestionType;
  readonly tier: BlitzQuestionTier;
  readonly payload: BlitzPayload;
  readonly answer: string;
}

function addContentIssues(
  content: BlitzQuestionContent,
  context: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path?: (string | number)[];
    }) => void;
  },
): void {
  const { payload } = content;

  if (content.type !== payload.kind) {
    context.addIssue({
      code: "custom",
      message: `type "${content.type}" must match the payload kind "${payload.kind}"`,
      path: ["type"],
    });
  }

  payload.options.forEach((option, index) => {
    const duplicateIndex = payload.options.findIndex(
      (other, otherIndex) => otherIndex < index && other === option,
    );
    if (duplicateIndex !== -1) {
      context.addIssue({
        code: "custom",
        message: `Duplicate option "${option}"; the four choices must be distinct`,
        path: ["payload", "options", index],
      });
    }
  });

  if (!payload.options.includes(content.answer)) {
    context.addIssue({
      code: "custom",
      message: "answer must be the exact text of one of the four options",
      path: ["answer"],
    });
  }

  if (payload.kind === "sequence" && payload.missingIndex >= payload.termsCount) {
    context.addIssue({
      code: "custom",
      message: "missingIndex must point inside the shown terms",
      path: ["payload", "missingIndex"],
    });
  }

  if (payload.kind === "odd_one_out") {
    const counts = new Map<string, number>();
    for (const category of payload.categories) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    const majority = [...counts.values()].filter((count) => count === 3).length;
    const singleton = [...counts.values()].filter((count) => count === 1).length;
    if (majority !== 1 || singleton !== 1) {
      context.addIssue({
        code: "custom",
        message:
          "categories must place exactly three options in one shared category and one option alone",
        path: ["payload", "categories"],
      });
    }
  }

  if (payload.kind === "pattern") {
    payload.cycle.forEach((item, index) => {
      if (payload.cycle.indexOf(item) !== index) {
        context.addIssue({
          code: "custom",
          message: `Duplicate cycle entry "${item}"; cycle items must be distinct`,
          path: ["payload", "cycle", index],
        });
      }
    });
  }
}

const blitzContentRefinement = {
  superRefine: (
    content: BlitzQuestionContent,
    context: Parameters<typeof addContentIssues>[1],
  ) => addContentIssues(content, context),
};

/** Bank question content: type, tier, payload, and the exact answer string. */
export const blitzQuestionContentSchema = z
  .strictObject({
    type: z.enum(BLITZ_QUESTION_TYPES),
    tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    payload: blitzPayloadSchema,
    answer: optionTextSchema,
  })
  .superRefine(blitzContentRefinement.superRefine);

/** A draft-file bank item: content plus its local UUID file identity. */
export const blitzBankItemSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.enum(BLITZ_QUESTION_TYPES),
    tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    payload: blitzPayloadSchema,
    answer: optionTextSchema,
  })
  .superRefine(blitzContentRefinement.superRefine);

export type BlitzBankItem = z.infer<typeof blitzBankItemSchema>;

/**
 * Independently derives the correct answer from the machine metadata alone —
 * the PRD §6 recomputation. Returns null when the metadata does not determine
 * a well-formed answer (a negative subtraction, an inexact division, odd-one-
 * out categories without a 3+1 split), which the validation script reports as
 * a hard issue.
 */
export function recomputeAnswer(item: {
  readonly type: BlitzQuestionType;
  readonly payload: BlitzPayload;
}): string | null {
  const { payload } = item;

  if (item.type !== payload.kind) {
    return null;
  }

  if (payload.kind === "arithmetic") {
    const { a, b, op } = payload;
    switch (op) {
      case "+":
        return String(a + b);
      case "−":
        return a >= b ? String(a - b) : null;
      case "×":
        return String(a * b);
      case "÷":
        return b !== 0 && a % b === 0 ? String(a / b) : null;
    }
  }

  if (payload.kind === "sequence") {
    return String(sequenceTermAt(payload.rule, payload.missingIndex));
  }

  if (payload.kind === "odd_one_out") {
    const counts = new Map<string, number>();
    for (const category of payload.categories) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    const tallies = [...counts.values()];
    // Same strict 3+1 rule as the schema: anything else is undetermined.
    if (tallies.filter((count) => count === 3).length !== 1) {
      return null;
    }
    const oddCategory = [...counts.entries()].find(([, count]) => count === 1);
    const oddIndex =
      oddCategory === undefined ? -1 : payload.categories.indexOf(oddCategory[0]);
    return oddIndex === -1 ? null : (payload.options[oddIndex] ?? null);
  }

  return payload.cycle[payload.shownCount % payload.cycle.length] ?? null;
}

/** The sequence value at a zero-based term position, per the declared rule. */
export function sequenceTermAt(
  rule: z.infer<typeof blitzSequenceRuleSchema>,
  index: number,
): number {
  if (rule.kind === "arithmetic") {
    return rule.start + rule.step * index;
  }
  let value = rule.start;
  for (let position = 0; position < index; position += 1) {
    value *= rule.ratio;
  }
  return value;
}

interface NumericWindow {
  readonly min: number;
  readonly max: number;
}

export interface BlitzArithmeticTierRule {
  readonly operators: readonly ArithmeticOperator[];
  readonly addSubRange: NumericWindow;
  readonly multiplyRange: NumericWindow;
  /** Quotient and divisor share this window; the dividend is their product. */
  readonly divideRange: NumericWindow;
}

/**
 * Difficulty windows for arithmetic per tier. An unused operation carries the
 * empty window 0–0, so an out-of-place operand fails the tier check even if
 * the operator list ever changed by mistake.
 */
export const BLITZ_ARITHMETIC_TIER_RULES: Readonly<
  Record<BlitzQuestionTier, BlitzArithmeticTierRule>
> = {
  1: {
    operators: ["+", "−"],
    addSubRange: { min: 2, max: 24 },
    multiplyRange: { min: 0, max: 0 },
    divideRange: { min: 0, max: 0 },
  },
  2: {
    operators: ["+", "−", "×"],
    addSubRange: { min: 10, max: 60 },
    multiplyRange: { min: 2, max: 15 },
    divideRange: { min: 0, max: 0 },
  },
  3: {
    operators: ["×", "÷"],
    addSubRange: { min: 25, max: 120 },
    multiplyRange: { min: 4, max: 22 },
    divideRange: { min: 3, max: 20 },
  },
};

export interface BlitzSequenceTierRule {
  readonly rules: readonly ("arithmetic" | "geometric")[];
  readonly arithmeticStartRange: NumericWindow;
  readonly arithmeticStepRange: NumericWindow;
  readonly allowDescending: boolean;
  readonly geometricStartRange: NumericWindow;
  readonly geometricRatioRange: NumericWindow;
}

export const BLITZ_SEQUENCE_TIER_RULES: Readonly<
  Record<BlitzQuestionTier, BlitzSequenceTierRule>
> = {
  1: {
    rules: ["arithmetic"],
    arithmeticStartRange: { min: 1, max: 20 },
    arithmeticStepRange: { min: 2, max: 8 },
    allowDescending: false,
    geometricStartRange: { min: 0, max: 0 },
    geometricRatioRange: { min: 0, max: 0 },
  },
  2: {
    rules: ["arithmetic"],
    arithmeticStartRange: { min: 5, max: 45 },
    arithmeticStepRange: { min: 3, max: 11 },
    allowDescending: true,
    geometricStartRange: { min: 0, max: 0 },
    geometricRatioRange: { min: 0, max: 0 },
  },
  3: {
    rules: ["arithmetic", "geometric"],
    arithmeticStartRange: { min: 10, max: 80 },
    arithmeticStepRange: { min: 6, max: 15 },
    allowDescending: true,
    geometricStartRange: { min: 1, max: 15 },
    geometricRatioRange: { min: 2, max: 4 },
  },
};

/**
 * The machine category labels for odd-one-out, pinned to a tier each. The
 * categories are metadata (never displayed); the word pools per category live
 * in the generator, which must draw both the shared category and the odd one
 * from pools of the question's own tier.
 */
export const BLITZ_ODD_ONE_OUT_CATEGORY_TIERS: Readonly<
  Record<string, BlitzQuestionTier>
> = {
  // Tier 1 — broad, concrete everyday groups (12 orthogonal categories).
  الحيوانات: 1,
  الفواكه: 1,
  الألوان: 1,
  أجزاء_الجسم: 1,
  الأشهر_الميلادية: 1,
  الملابس: 1,
  الأشكال_الهندسية: 1,
  أفراد_الأسرة: 1,
  أثاث_المنزل: 1,
  الطقس_والمناخ: 1,
  المشروبات: 1,
  المباني_والمرافق: 1,
  // Tier 2 — familiar world-knowledge groups (12 orthogonal categories).
  المهن: 2,
  الرياضات: 2,
  وسائل_النقل: 2,
  البلدان: 2,
  الخضروات: 2,
  الطيور: 2,
  الآلات_الموسيقية: 2,
  الأجرام_السماوية: 2,
  التضاريس_الطبيعية: 2,
  الحشرات: 2,
  المواد_الدراسية: 2,
  الوحدات_الزمنية: 2,
  // Tier 3 — finer, specialized, or abstract groups (12 orthogonal categories).
  أدوات_المطبخ: 3,
  أدوات_المكتب: 3,
  المشاعر: 3,
  المعادن: 3,
  العملات_العالمية: 3,
  الأحجار_الكريمة: 3,
  فروع_المعرفة: 3,
  التوابل_والأعشاب: 3,
  أدوات_النجارة_والبناء: 3,
  الفنون_الأدبية: 3,
  الكائنات_البحرية: 3,
  الأجهزة_التقنية: 3,
};

export const BLITZ_PATTERN_TIER_RULES: Readonly<
  Record<
    BlitzQuestionTier,
    { readonly cycleLengthMin: number; readonly cycleLengthMax: number }
  >
> = {
  1: { cycleLengthMin: 2, cycleLengthMax: 2 },
  2: { cycleLengthMin: 2, cycleLengthMax: 3 },
  3: { cycleLengthMin: 3, cycleLengthMax: 4 },
};

function inWindow(value: number, window: NumericWindow): boolean {
  return value >= window.min && value <= window.max;
}

/**
 * Whether a question's tier label matches its difficulty metadata (PRD §6:
 * tier labels verified against difficulty metadata). Structural validity is
 * the schema's job; this is the pure tier proof the validation script calls.
 */
export function blitzTierMatchesDifficulty(item: {
  readonly type: BlitzQuestionType;
  readonly tier: BlitzQuestionTier;
  readonly payload: BlitzPayload;
}): boolean {
  const { payload, tier } = item;

  if (item.type !== payload.kind) {
    return false;
  }

  if (payload.kind === "arithmetic") {
    const rule = BLITZ_ARITHMETIC_TIER_RULES[tier]!;
    if (!rule.operators.includes(payload.op)) {
      return false;
    }
    if (payload.op === "+" || payload.op === "−") {
      return (
        inWindow(payload.a, rule.addSubRange) &&
        inWindow(payload.b, rule.addSubRange) &&
        (payload.op === "+" || payload.a >= payload.b)
      );
    }
    if (payload.op === "×") {
      return (
        inWindow(payload.a, rule.multiplyRange) &&
        inWindow(payload.b, rule.multiplyRange)
      );
    }
    return (
      payload.b !== 0 &&
      payload.a % payload.b === 0 &&
      inWindow(payload.b, rule.divideRange) &&
      inWindow(payload.a / payload.b, rule.divideRange)
    );
  }

  if (payload.kind === "sequence") {
    const rule = BLITZ_SEQUENCE_TIER_RULES[tier]!;
    if (!rule.rules.includes(payload.rule.kind)) {
      return false;
    }
    if (payload.rule.kind === "arithmetic") {
      const stepMagnitude = Math.abs(payload.rule.step);
      const directionAllowed =
        payload.rule.step > 0 || (rule.allowDescending && payload.rule.step < 0);
      const lastTerm = sequenceTermAt(payload.rule, payload.termsCount - 1);
      return (
        payload.rule.step !== 0 &&
        directionAllowed &&
        lastTerm >= 0 &&
        inWindow(payload.rule.start, rule.arithmeticStartRange) &&
        inWindow(stepMagnitude, rule.arithmeticStepRange)
      );
    }
    return (
      inWindow(payload.rule.start, rule.geometricStartRange) &&
      inWindow(payload.rule.ratio, rule.geometricRatioRange)
    );
  }

  if (payload.kind === "odd_one_out") {
    const categoryTiers = [...new Set(payload.categories)].map(
      (category) => BLITZ_ODD_ONE_OUT_CATEGORY_TIERS[category],
    );
    return (
      categoryTiers.length === 2 &&
      categoryTiers.every((categoryTier) => categoryTier === tier)
    );
  }

  const rule = BLITZ_PATTERN_TIER_RULES[tier]!;
  return (
    payload.cycle.length >= rule.cycleLengthMin &&
    payload.cycle.length <= rule.cycleLengthMax
  );
}
