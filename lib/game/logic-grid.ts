import { z } from "zod";

export const LOGIC_GRID_SIZES = [3, 4] as const;

export type LogicGridSize = (typeof LOGIC_GRID_SIZES)[number];

/** PRD §5.7: Logic Grid XP is the per-puzzle `xp_reward`, pinned per size. */
export const LOGIC_XP_REWARD: Record<LogicGridSize, number> = { 3: 50, 4: 90 };

/** Clue-count windows per size (PRD §5.13: 3–4 categories × 3–4 items). */
export const LOGIC_CLUE_COUNT_RANGES: Record<
  LogicGridSize,
  { readonly min: number; readonly max: number }
> = {
  3: { min: 3, max: 9 },
  4: { min: 4, max: 16 },
};

const nonEmptyTextSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Must not be empty");

/**
 * A machine-checkable relation. Category 0 is the primary (people) category;
 * every other category maps its items onto primary items, so relations always
 * reference categories 1..size-1. The authored Arabic `text` of a clue is what
 * players read and the founder reviews; the relation is what the checker
 * verifies — the two can never silently disagree.
 */
export type LogicRelation =
  | {
      readonly kind: "is";
      readonly category: number;
      readonly item: number;
      readonly primary: number;
    }
  | {
      readonly kind: "isNot";
      readonly category: number;
      readonly item: number;
      readonly primary: number;
    }
  | {
      readonly kind: "together";
      readonly categoryA: number;
      readonly itemA: number;
      readonly categoryB: number;
      readonly itemB: number;
    }
  | {
      readonly kind: "apart";
      readonly categoryA: number;
      readonly itemA: number;
      readonly categoryB: number;
      readonly itemB: number;
    };

export function relationIndicesAreValid(
  relation: LogicRelation,
  size: number,
): boolean {
  const inRange = (value: number, min: number) =>
    Number.isInteger(value) && value >= min && value < size;

  if (relation.kind === "is" || relation.kind === "isNot") {
    return (
      inRange(relation.category, 1) &&
      inRange(relation.item, 0) &&
      inRange(relation.primary, 0)
    );
  }
  return (
    inRange(relation.categoryA, 1) &&
    inRange(relation.itemA, 0) &&
    inRange(relation.categoryB, 1) &&
    inRange(relation.itemB, 0) &&
    relation.categoryA !== relation.categoryB
  );
}

/** Whether one clue's relation holds on a full assignment of the grid. */
export function clueHolds(
  clue: { relation: LogicRelation },
  solution: readonly (readonly number[])[],
): boolean {
  const { relation } = clue;
  if (!relationIndicesAreValid(relation, solution.length + 1)) {
    return false;
  }

  switch (relation.kind) {
    case "is":
      return solution[relation.category - 1]![relation.item] === relation.primary;
    case "isNot":
      return solution[relation.category - 1]![relation.item] !== relation.primary;
    case "together":
      return (
        solution[relation.categoryA - 1]![relation.itemA] ===
        solution[relation.categoryB - 1]![relation.itemB]
      );
    case "apart":
      return (
        solution[relation.categoryA - 1]![relation.itemA] !==
        solution[relation.categoryB - 1]![relation.itemB]
      );
  }
}

export function allCluesHold(
  clues: readonly { relation: LogicRelation }[],
  solution: readonly (readonly number[])[],
): boolean {
  return clues.every((clue) => clueHolds(clue, solution));
}

function buildPermutations(size: number): readonly (readonly number[])[] {
  const results: number[][] = [];
  const permute = (current: number[], remaining: readonly number[]): void => {
    if (remaining.length === 0) {
      results.push([...current]);
      return;
    }
    for (let index = 0; index < remaining.length; index += 1) {
      current.push(remaining[index]!);
      permute(
        current,
        remaining.filter((_, position) => position !== index),
      );
      current.pop();
    }
  };
  permute(
    [],
    Array.from({ length: size }, (_, index) => index),
  );
  return results;
}

/**
 * Counts the solutions of a clue set by exhaustive enumeration of the whole
 * assignment space (size!^(size-1) — at most 13,824 for a 4×4 grid), stopping
 * as soon as `cap` are found. A returned count of 1 proves the solution is
 * unique (PRD §6); 0 proves the clues contradict each other.
 */
export function countSolutions(
  payload: {
    readonly size: number;
    readonly clues: readonly { relation: LogicRelation }[];
  },
  cap = 2,
): number {
  if (cap < 1) {
    return 0;
  }

  const rows = buildPermutations(payload.size);
  const rowCount = payload.size - 1;
  const combination: number[][] = Array.from({ length: rowCount }, () => []);
  let count = 0;

  const walk = (depth: number): boolean => {
    if (depth === rowCount) {
      if (allCluesHold(payload.clues, combination)) {
        count += 1;
        return count >= cap;
      }
      return false;
    }
    for (const row of rows) {
      combination[depth] = [...row];
      if (walk(depth + 1)) {
        return true;
      }
    }
    return false;
  };

  walk(0);
  return count;
}

export function hasUniqueSolution(payload: {
  readonly size: number;
  readonly clues: readonly { relation: LogicRelation }[];
}): boolean {
  return countSolutions(payload, 2) === 1;
}

/** Whether a row is an exact permutation of 0..size-1. */
export function isPermutation(row: readonly number[], size: number): boolean {
  if (row.length !== size) {
    return false;
  }
  const seen = new Set<number>();
  for (const value of row) {
    if (!Number.isInteger(value) || value < 0 || value >= size || seen.has(value)) {
      return false;
    }
    seen.add(value);
  }
  return true;
}

/**
 * Whether every clue holds on the stored solution — the PRD §6 acceptance
 * check over the bank content shape. Together with hasUniqueSolution it
 * proves the stored solution is the one and only model of the clues.
 */
export function checkSolution(content: {
  readonly size: number;
  readonly payload: { readonly clues: readonly { relation: LogicRelation }[] };
  readonly solution: readonly (readonly number[])[];
}): boolean {
  if (content.solution.length !== content.size - 1) {
    return false;
  }
  if (!content.solution.every((row) => isPermutation(row, content.size))) {
    return false;
  }
  return allCluesHold(content.payload.clues, content.solution);
}

export const logicSizeSchema = z.union([z.literal(3), z.literal(4)]);

export const logicRelationSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("is"),
    category: z.number().int(),
    item: z.number().int(),
    primary: z.number().int(),
  }),
  z.strictObject({
    kind: z.literal("isNot"),
    category: z.number().int(),
    item: z.number().int(),
    primary: z.number().int(),
  }),
  z.strictObject({
    kind: z.literal("together"),
    categoryA: z.number().int(),
    itemA: z.number().int(),
    categoryB: z.number().int(),
    itemB: z.number().int(),
  }),
  z.strictObject({
    kind: z.literal("apart"),
    categoryA: z.number().int(),
    itemA: z.number().int(),
    categoryB: z.number().int(),
    itemB: z.number().int(),
  }),
]);

export const logicClueSchema = z.strictObject({
  text: nonEmptyTextSchema,
  relation: logicRelationSchema,
});

export const logicCategorySchema = z.strictObject({
  label: nonEmptyTextSchema,
  items: z.array(nonEmptyTextSchema),
});

export const logicPayloadSchema = z.strictObject({
  title: nonEmptyTextSchema,
  categories: z.array(logicCategorySchema),
  clues: z.array(logicClueSchema),
});

export type LogicCategory = z.infer<typeof logicCategorySchema>;
export type LogicClue = z.infer<typeof logicClueSchema>;
export type LogicPayload = z.infer<typeof logicPayloadSchema>;

const logicSolutionSchema = z.array(z.array(z.number().int()));

function firstDuplicate(
  values: readonly string[],
): { readonly value: string; readonly index: number } | null {
  const firstIndex = new Map<string, number>();
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index]!;
    const previous = firstIndex.get(value);
    if (previous !== undefined) {
      return { value, index };
    }
    firstIndex.set(value, index);
  }
  return null;
}

/**
 * Validates the client-visible puzzle payload (categories, unique items, clue
 * count window, relation bounds, and unique clue texts) without requiring the
 * server-only solution array.
 */
export function addLogicPayloadIssues(
  input: {
    readonly size: LogicGridSize;
    readonly payload: LogicPayload;
  },
  context: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path?: (string | number)[];
    }) => void;
  },
): void {
  const { size, payload } = input;

  if (payload.categories.length !== size) {
    context.addIssue({
      code: "custom",
      message: `Payload must hold exactly ${size} categories`,
      path: ["payload", "categories"],
    });
  }

  payload.categories.forEach((category, categoryIndex) => {
    if (category.items.length !== size) {
      context.addIssue({
        code: "custom",
        message: `Each category must hold exactly ${size} items`,
        path: ["payload", "categories", categoryIndex, "items"],
      });
    }
  });

  const duplicateLabel = firstDuplicate(
    payload.categories.map((category) => category.label.trim()),
  );
  if (duplicateLabel) {
    context.addIssue({
      code: "custom",
      message: `Duplicate category label "${duplicateLabel.value}"`,
      path: ["payload", "categories", duplicateLabel.index, "label"],
    });
  }

  const seenItems = new Map<string, { categoryIndex: number; itemIndex: number }>();
  payload.categories.forEach((category, categoryIndex) => {
    category.items.forEach((item, itemIndex) => {
      const key = item.trim();
      const previous = seenItems.get(key);
      if (previous) {
        context.addIssue({
          code: "custom",
          message: `Item "${item}" repeats ${previous.categoryIndex}.${previous.itemIndex}; items must be unique across the grid`,
          path: ["payload", "categories", categoryIndex, "items", itemIndex],
        });
      } else {
        seenItems.set(key, { categoryIndex, itemIndex });
      }
    });
  });

  const range = LOGIC_CLUE_COUNT_RANGES[size]!;
  if (payload.clues.length < range.min || payload.clues.length > range.max) {
    context.addIssue({
      code: "custom",
      message: `Clue count must be ${range.min}–${range.max} for a ${size}×${size} grid`,
      path: ["payload", "clues"],
    });
  }

  payload.clues.forEach((clue, clueIndex) => {
    const { relation } = clue;
    if (!relationIndicesAreValid(relation, size)) {
      context.addIssue({
        code: "custom",
        message:
          "Relation indices out of range: categories 1..size-1 (0 is the primary), items 0..size-1, and the two categories of together/apart must differ",
        path: ["payload", "clues", clueIndex, "relation"],
      });
    }
  });

  const duplicateText = firstDuplicate(payload.clues.map((clue) => clue.text.trim()));
  if (duplicateText) {
    context.addIssue({
      code: "custom",
      message: `Duplicate clue text "${duplicateText.value}"`,
      path: ["payload", "clues", duplicateText.index, "text"],
    });
  }
}

function addContentIssues(
  content: {
    readonly size: LogicGridSize;
    readonly payload: LogicPayload;
    readonly solution: readonly (readonly number[])[];
  },
  context: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path?: (string | number)[];
    }) => void;
  },
): void {
  addLogicPayloadIssues(content, context);

  const { size, payload } = content;

  if (content.solution.length !== size - 1) {
    context.addIssue({
      code: "custom",
      message: `Solution must hold exactly ${size - 1} permutation row(s), one per non-primary category`,
      path: ["solution"],
    });
    return;
  }
  const brokenRow = content.solution.findIndex((row) => !isPermutation(row, size));
  if (brokenRow !== -1) {
    context.addIssue({
      code: "custom",
      message: `Solution row ${brokenRow} must be a permutation of 0..${size - 1}`,
      path: ["solution", brokenRow],
    });
    return;
  }
  if (!allCluesHold(payload.clues, content.solution)) {
    context.addIssue({
      code: "custom",
      message: "Every clue must hold on the stored solution",
      path: ["solution"],
    });
  }
}

/** Bank puzzle content: title, categories, MSA clues, and the unique solution. */
export const logicPuzzleContentSchema = z
  .strictObject({
    size: logicSizeSchema,
    payload: logicPayloadSchema,
    solution: logicSolutionSchema,
  })
  .superRefine((content, context) => {
    addContentIssues(content, context);
  });

/** A draft-file bank item: content plus its local UUID file identity. */
export const logicBankItemSchema = z
  .strictObject({
    id: z.uuid(),
    size: logicSizeSchema,
    payload: logicPayloadSchema,
    solution: logicSolutionSchema,
  })
  .superRefine((item, context) => {
    addContentIssues(item, context);
  });

export type LogicContent = z.infer<typeof logicPuzzleContentSchema>;
export type LogicBankItem = z.infer<typeof logicBankItemSchema>;
