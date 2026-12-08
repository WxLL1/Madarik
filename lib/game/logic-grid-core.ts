export const LOGIC_GRID_SIZES = [3, 4] as const;

export type LogicGridSize = (typeof LOGIC_GRID_SIZES)[number];

/** PRD §5.7: Logic Grid XP is the per-puzzle `xp_reward`, pinned per size. */
export const LOGIC_XP_REWARD: Record<LogicGridSize, number> = { 3: 50, 4: 90 };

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

export interface LogicClue {
  readonly text: string;
  readonly relation: LogicRelation;
}

export interface LogicCategory {
  readonly label: string;
  readonly items: readonly string[];
}

export interface LogicPayload {
  readonly title: string;
  readonly categories: readonly LogicCategory[];
  readonly clues: readonly LogicClue[];
}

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
