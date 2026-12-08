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

/** Display glyphs for the arithmetic operators (proper −, ×, ÷ signs). */
export const BLITZ_ARITHMETIC_OPERATORS = ["+", "−", "×", "÷"] as const;

export type ArithmeticOperator = (typeof BLITZ_ARITHMETIC_OPERATORS)[number];
