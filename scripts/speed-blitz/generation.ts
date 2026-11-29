import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  BLITZ_ARITHMETIC_TIER_RULES,
  BLITZ_ODD_ONE_OUT_CATEGORY_TIERS,
  BLITZ_OPTION_COUNT,
  BLITZ_PATTERN_TIER_RULES,
  BLITZ_QUESTION_TYPES,
  BLITZ_SEQUENCE_TIER_RULES,
  blitzBankItemSchema,
  blitzQuestionContentSchema,
  recomputeAnswer,
  type BlitzBankItem,
  type BlitzQuestionContent,
  type BlitzQuestionTier,
} from "../../lib/game/speed-blitz";
import { shuffle, type RandomSource } from "../../lib/game/shuffle";

const BLITZ_TIER_CHOICES = ["all", "1", "2", "3"] as const;

export const DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

/**
 * Odd-one-out word pools per registered category (BLITZ_ODD_ONE_OUT_CATEGORY_TIERS).
 * Words are what players see — real MSA words; the category keys are machine
 * metadata and are never displayed. The generator draws the three shared words
 * and the odd word from two same-tier pools.
 */
const ODD_ONE_OUT_WORDS: Readonly<Record<string, readonly string[]>> = {
  الحيوانات: ["أسد", "قط", "أرنب", "حصان", "جمل", "نمر"],
  الفواكه: ["تفاح", "موز", "برتقال", "عنب", "مانجو", "رمان"],
  الألوان: ["أحمر", "أزرق", "أخضر", "أصفر", "بنفسجي", "بني"],
  أجزاء_الجسم: ["رأس", "يد", "قدم", "عين", "أنف", "أذن"],
  المهن: ["طبيب", "مهندس", "معلم", "مزارع", "حداد", "خباز"],
  الرياضات: ["السباحة", "التنس", "كرة القدم", "الجري", "الملاكمة", "الكاراتيه"],
  وسائل_النقل: ["سيارة", "حافلة", "قطار", "دراجة", "سفينة", "طائرة"],
  البلدان: ["السعودية", "مصر", "الأردن", "قطر", "الكويت", "البحرين"],
  أدوات_المطبخ: ["ملعقة", "سكين", "مقلاة", "قدر", "مصفاة", "صحن"],
  أدوات_المكتب: ["قلم", "مسطرة", "دفتر", "ممحاة", "مقص", "مشبك"],
  المشاعر: ["فرح", "حزن", "غضب", "قلق", "خوف", "دهشة"],
  المعادن: ["حديد", "نحاس", "ذهب", "فضة", "ألومنيوم", "رصاص"],
};

/** Ready-made cycles per length; the tier window picks which lengths appear. */
const PATTERN_CYCLES: Readonly<Record<number, readonly (readonly string[])[]>> = {
  2: [
    ["شمس", "قمر"],
    ["ليلة", "نهار"],
    ["صيف", "شتاء"],
    ["سحاب", "مطر"],
  ],
  3: [
    ["فجر", "ظهر", "عشاء"],
    ["قهوة", "شاي", "عصير"],
    ["ذهب", "فضة", "نحاس"],
    ["جبل", "بحر", "صحراء"],
  ],
  4: [
    ["ربيع", "صيف", "خريف", "شتاء"],
    ["شمال", "جنوب", "شرق", "غرب"],
    ["نار", "ماء", "هواء", "تراب"],
  ],
};

const PATTERN_DISTRACTOR_WORDS: readonly string[] = [
  "ريح",
  "ثلج",
  "رمل",
  "نار",
  "مطر",
  "سحاب",
  "نجمة",
  "شمس",
  "قمر",
  "زهرة",
  "جبل",
  "نهر",
  "ماء",
  "نور",
];

function randomInt(
  window: { readonly min: number; readonly max: number },
  random: RandomSource,
): number {
  return window.min + Math.floor(random() * (window.max - window.min + 1));
}

function pick<T>(items: readonly T[], random: RandomSource): T {
  return items[Math.floor(random() * items.length)]!;
}

function numericDistractors(
  correct: number,
  candidates: readonly number[],
  random: RandomSource,
): string[] {
  const pool = [
    ...candidates,
    correct + 1,
    correct - 1,
    correct + 2,
    correct - 2,
    correct + 10,
    correct - 10,
  ].filter(
    (value, index, all) =>
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value !== correct &&
      all.indexOf(value) === index,
  );
  return shuffle(pool, random)
    .slice(0, BLITZ_OPTION_COUNT - 1)
    .map(String);
}

function assembleOptions(
  correct: string,
  distractors: readonly string[],
  random: RandomSource,
): {
  readonly options: string[];
  readonly answer: string;
} {
  return {
    options: shuffle([correct, ...distractors], random),
    answer: correct,
  };
}

function createArithmeticContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_ARITHMETIC_TIER_RULES[tier]!;
  const op = pick(rule.operators, random);
  let a: number;
  let b: number;
  let correct: number;

  if (op === "+" || op === "−") {
    a = randomInt(rule.addSubRange, random);
    b = randomInt(rule.addSubRange, random);
    if (op === "−" && b > a) {
      [a, b] = [b, a];
    }
    correct = op === "+" ? a + b : a - b;
  } else if (op === "×") {
    a = randomInt(rule.multiplyRange, random);
    b = randomInt(rule.multiplyRange, random);
    correct = a * b;
  } else {
    b = randomInt(rule.divideRange, random);
    const quotient = randomInt(rule.divideRange, random);
    a = b * quotient;
    correct = quotient;
  }

  const opSpecific =
    op === "×"
      ? [(a + 1) * b, a * (b + 1), Math.max(0, a * (b - 1))]
      : op === "+"
        ? [Math.max(0, a - b), a + b + 1]
        : op === "−"
          ? [a + b, Math.max(0, a - b - 1)]
          : [a + b, Math.max(0, a - b)];

  const distractors = numericDistractors(correct, opSpecific, random);
  const { options, answer } = assembleOptions(String(correct), distractors, random);

  return {
    type: "arithmetic",
    tier,
    payload: { kind: "arithmetic", prompt: `احسب: ${a} ${op} ${b}`, options, a, b, op },
    answer,
  };
}

function createSequenceContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_SEQUENCE_TIER_RULES[tier]!;
  const ruleKind = pick(rule.rules, random);
  const termsCount = 4 + Math.floor(random() * 2);
  const missingIndex = Math.floor(random() * termsCount);

  const sequenceRule =
    ruleKind === "arithmetic"
      ? {
          kind: "arithmetic" as const,
          start: randomInt(rule.arithmeticStartRange, random),
          step: randomInt(rule.arithmeticStepRange, random),
        }
      : {
          kind: "geometric" as const,
          start: randomInt(rule.geometricStartRange, random),
          ratio: randomInt(rule.geometricRatioRange, random),
        };

  const termAt = (index: number): number =>
    sequenceRule.kind === "arithmetic"
      ? sequenceRule.start + sequenceRule.step * index
      : sequenceRule.start * sequenceRule.ratio ** index;

  const correct = termAt(missingIndex);
  const stepDistractors =
    sequenceRule.kind === "arithmetic"
      ? [correct + sequenceRule.step, Math.max(0, correct - sequenceRule.step)]
      : [correct + sequenceRule.ratio, correct * sequenceRule.ratio];
  const neighborTerms = [missingIndex + 1, missingIndex - 1]
    .filter((index) => index >= 0 && index !== missingIndex)
    .map(termAt);

  const distractors = numericDistractors(
    correct,
    [...stepDistractors, ...neighborTerms],
    random,
  );
  const { options, answer } = assembleOptions(String(correct), distractors, random);

  const terms = Array.from({ length: termsCount }, (_, index) =>
    index === missingIndex ? "؟" : String(termAt(index)),
  );

  return {
    type: "sequence",
    tier,
    payload: {
      kind: "sequence",
      prompt: `ما العدد الناقص في المتتالية؟ ${terms.join("، ")}`,
      options,
      rule: sequenceRule,
      missingIndex,
      termsCount,
    },
    answer,
  };
}

function tierCategories(tier: BlitzQuestionTier): string[] {
  return Object.entries(BLITZ_ODD_ONE_OUT_CATEGORY_TIERS)
    .filter(([, categoryTier]) => categoryTier === tier)
    .map(([category]) => category);
}

function createOddOneOutContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const [majorityCategory, oddCategory] = shuffle(tierCategories(tier), random);
  const majorityWords = shuffle(ODD_ONE_OUT_WORDS[majorityCategory!]!, random).slice(
    0,
    3,
  );
  const oddWord = pick(ODD_ONE_OUT_WORDS[oddCategory!]!, random);

  const paired = shuffle(
    [
      ...majorityWords.map((word) => ({ word, category: majorityCategory! })),
      { word: oddWord, category: oddCategory! },
    ],
    random,
  );

  const draft: BlitzQuestionContent = {
    type: "odd_one_out",
    tier,
    payload: {
      kind: "odd_one_out",
      prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
      options: paired.map((entry) => entry.word),
      categories: paired.map((entry) => entry.category),
    },
    answer: "",
  };
  const answer = recomputeAnswer(draft);
  if (answer === null) {
    throw new Error("Unable to recompute the odd one out of the drawn categories.");
  }
  return { ...draft, answer };
}

function createPatternContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_PATTERN_TIER_RULES[tier]!;
  const cycleLength = randomInt(
    { min: rule.cycleLengthMin, max: rule.cycleLengthMax },
    random,
  );
  const cycle = pick(PATTERN_CYCLES[cycleLength]!, random);
  const shownCount = 4 + Math.floor(random() * 3);
  const correct = cycle[shownCount % cycle.length]!;

  const distractorPool = [
    ...cycle.filter((item) => item !== correct),
    ...PATTERN_DISTRACTOR_WORDS.filter(
      (word) => !cycle.includes(word) && word !== correct,
    ),
  ];
  const distractors = shuffle(distractorPool, random).slice(0, BLITZ_OPTION_COUNT - 1);
  const { options, answer } = assembleOptions(correct, distractors, random);

  const shown = Array.from(
    { length: shownCount },
    (_, index) => cycle[index % cycle.length]!,
  );

  return {
    type: "pattern",
    tier,
    payload: {
      kind: "pattern",
      prompt: `ما العنصر التالي في النمط؟ ${shown.join("، ")}`,
      options,
      cycle: [...cycle],
      shownCount,
    },
    answer,
  };
}

export function createBlitzQuestion(
  type: (typeof BLITZ_QUESTION_TYPES)[number],
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const content =
    type === "arithmetic"
      ? createArithmeticContent(tier, random)
      : type === "sequence"
        ? createSequenceContent(tier, random)
        : type === "odd_one_out"
          ? createOddOneOutContent(tier, random)
          : createPatternContent(tier, random);

  return blitzQuestionContentSchema.parse(content);
}

function contentFingerprint(item: {
  readonly type: string;
  readonly tier: number;
  readonly payload: unknown;
  readonly answer: string;
}): string {
  return JSON.stringify([item.type, item.tier, item.payload, item.answer]);
}

export interface BlitzGenerationPlan {
  readonly perTier: number;
  readonly tiers: readonly BlitzQuestionTier[];
  readonly types: readonly (typeof BLITZ_QUESTION_TYPES)[number][];
}

/**
 * Splits a per-tier count evenly across the selected question types, handing
 * the remainder to the earlier types so the total is always exact.
 */
export function planGeneration(
  perTier: number,
  tiers: readonly BlitzQuestionTier[],
  types: readonly (typeof BLITZ_QUESTION_TYPES)[number][],
): readonly {
  readonly tier: BlitzQuestionTier;
  readonly type: (typeof BLITZ_QUESTION_TYPES)[number];
}[] {
  const plan: {
    tier: BlitzQuestionTier;
    type: (typeof BLITZ_QUESTION_TYPES)[number];
  }[] = [];
  for (const tier of tiers) {
    const base = Math.floor(perTier / types.length);
    const remainder = perTier % types.length;
    types.forEach((type, index) => {
      for (let count = 0; count < base + (index < remainder ? 1 : 0); count += 1) {
        plan.push({ tier, type });
      }
    });
  }
  return plan;
}

async function readExistingDrafts(directory: string): Promise<BlitzBankItem[]> {
  let fileNames: string[];
  try {
    fileNames = await readdir(directory);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const jsonFileNames = fileNames
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort();

  return Promise.all(
    jsonFileNames.map(async (fileName): Promise<BlitzBankItem> => {
      const filePath = path.join(directory, fileName);
      try {
        const input: unknown = JSON.parse(await readFile(filePath, "utf8"));
        return blitzBankItemSchema.parse(input);
      } catch (error) {
        throw new Error(`Invalid existing speed blitz draft: ${filePath}`, {
          cause: error,
        });
      }
    }),
  );
}

/** Bounded retries per question; degenerate draws are discarded, never repaired. */
const MAX_ATTEMPTS_FACTOR = 25;

/**
 * Generates the planned questions with a seeded random source, deduplicating
 * against the existing drafts and within the batch by content fingerprint.
 * Every item is Zod-parsed and its answer is produced by the same independent
 * recomputation the validator applies.
 */
export function generateBlitzQuestions(
  plan: BlitzGenerationPlan,
  random: RandomSource,
): BlitzBankItem[] {
  const fingerprints = new Set<string>();
  const items: BlitzBankItem[] = [];

  for (const { tier, type } of planGeneration(plan.perTier, plan.tiers, plan.types)) {
    let item: BlitzBankItem | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS_FACTOR; attempt += 1) {
      const content = createBlitzQuestion(type, tier, random);
      const candidate: BlitzBankItem = { id: randomUUID(), ...content };
      const fingerprint = contentFingerprint(candidate);
      if (fingerprints.has(fingerprint)) {
        continue;
      }
      fingerprints.add(fingerprint);
      item = candidate;
      break;
    }
    if (item === null) {
      throw new Error(
        `Unable to draw a distinct ${type} question for tier ${tier} within the attempt budget.`,
      );
    }
    items.push(item);
  }

  return items;
}

export type GenerationCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly perTier: number;
      readonly tier: BlitzQuestionTier | "all";
      readonly type: (typeof BLITZ_QUESTION_TYPES)[number] | "all";
      readonly output?: string;
    };

export function parseGenerationCliArgs(args: readonly string[]): GenerationCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      "per-tier": { type: "string" },
      tier: { type: "string" },
      type: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const perTier = values["per-tier"] === undefined ? 60 : Number(values["per-tier"]);
  if (!Number.isSafeInteger(perTier) || perTier < 1 || perTier > 500) {
    throw new Error("--per-tier must be a positive integer of at most 500.");
  }

  const tier = values.tier ?? "all";
  if (!(BLITZ_TIER_CHOICES as readonly string[]).includes(tier)) {
    throw new Error("--tier must be all, 1, 2, or 3.");
  }

  const type = values.type ?? "all";
  if (type !== "all" && !BLITZ_QUESTION_TYPES.includes(type as never)) {
    throw new Error(`--type must be all or one of ${BLITZ_QUESTION_TYPES.join(", ")}.`);
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    perTier,
    tier: tier as BlitzQuestionTier | "all",
    type: type as (typeof BLITZ_QUESTION_TYPES)[number] | "all",
    output: output === undefined ? undefined : path.resolve(output),
  };
}

/** Writes one draft per question; existing files are never overwritten. */
export async function generateBlitzDrafts(options: {
  readonly perTier: number;
  readonly tier: BlitzQuestionTier | "all";
  readonly type: (typeof BLITZ_QUESTION_TYPES)[number] | "all";
  readonly outputDirectory?: string;
  readonly random?: RandomSource;
}): Promise<string[]> {
  const outputDirectory =
    options.outputDirectory ?? DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY;
  const existing = await readExistingDrafts(outputDirectory);

  const tiers: readonly BlitzQuestionTier[] =
    options.tier === "all" ? [1, 2, 3] : [options.tier];
  const types = options.type === "all" ? [...BLITZ_QUESTION_TYPES] : [options.type];
  const items = generateBlitzQuestions(
    { perTier: options.perTier, tiers, types },
    options.random ?? Math.random,
  );

  const existingFingerprints = new Set(existing.map(contentFingerprint));
  const written: string[] = [];
  await mkdir(outputDirectory, { recursive: true });
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.has(fingerprint)) {
      continue;
    }
    existingFingerprints.add(fingerprint);
    const filePath = path.join(outputDirectory, `${item.id}.json`);
    await writeFile(filePath, `${JSON.stringify(item, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    written.push(filePath);
  }
  return written;
}
