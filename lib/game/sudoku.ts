import { z } from "zod";

export const SUDOKU_SIZES = [4, 6, 9] as const;

export type SudokuSize = (typeof SUDOKU_SIZES)[number];

export const SUDOKU_DIFFICULTIES = [1, 2, 3] as const;

export type SudokuDifficulty = (typeof SUDOKU_DIFFICULTIES)[number];

/**
 * A flat size² grid of digits. 0 marks an empty cell; the givens grid and the
 * completed solution share this representation (PRD §7 sudoku_puzzles payload).
 */
export type SudokuGrid = readonly number[];

interface BoxGeometry {
  readonly boxRows: number;
  readonly boxCols: number;
}

/** Classic rectangular regions only (PRD §5.12): 2×2, 2×3, and 3×3 boxes. */
const BOX_GEOMETRY: Record<SudokuSize, BoxGeometry> = {
  4: { boxRows: 2, boxCols: 2 },
  6: { boxRows: 2, boxCols: 3 },
  9: { boxRows: 3, boxCols: 3 },
};

export function boxDimensions(size: SudokuSize): BoxGeometry {
  return { ...BOX_GEOMETRY[size] };
}

export function rowOf(index: number, size: SudokuSize): number {
  return Math.floor(index / size);
}

export function colOf(index: number, size: SudokuSize): number {
  return index % size;
}

export function regionOf(index: number, size: SudokuSize): number {
  const { boxRows, boxCols } = BOX_GEOMETRY[size];
  return (
    Math.floor(Math.floor(index / size) / boxRows) * (size / boxCols) +
    Math.floor((index % size) / boxCols)
  );
}

function buildUnits(size: SudokuSize): readonly (readonly number[])[] {
  const units: number[][] = [];

  for (let row = 0; row < size; row += 1) {
    const unit: number[] = [];
    for (let column = 0; column < size; column += 1) {
      unit.push(row * size + column);
    }
    units.push(unit);
  }

  for (let column = 0; column < size; column += 1) {
    const unit: number[] = [];
    for (let row = 0; row < size; row += 1) {
      unit.push(row * size + column);
    }
    units.push(unit);
  }

  for (let region = 0; region < size; region += 1) {
    const unit: number[] = [];
    for (let index = 0; index < size * size; index += 1) {
      if (regionOf(index, size) === region) {
        unit.push(index);
      }
    }
    units.push(unit);
  }

  return units;
}

/**
 * Live conflict check (PRD §5.12): the indices of every filled cell that
 * duplicates a value within its row, column, or region. Fixed cells can be
 * part of a conflict too; the caller decides how to present each index.
 */
export function findConflicts(grid: SudokuGrid, size: SudokuSize): readonly number[] {
  const conflicts = new Set<number>();

  for (const unit of buildUnits(size)) {
    const holdersByValue = new Map<number, number[]>();
    for (const index of unit) {
      const value = grid[index] ?? 0;
      if (value === 0) {
        continue;
      }
      const holders = holdersByValue.get(value);
      if (holders) {
        holders.push(index);
      } else {
        holdersByValue.set(value, [index]);
      }
    }
    for (const holders of holdersByValue.values()) {
      if (holders.length > 1) {
        for (const index of holders) {
          conflicts.add(index);
        }
      }
    }
  }

  return [...conflicts].sort((first, second) => first - second);
}

/** A given (fixed) cell holds a nonzero digit; the zeros are editable. */
export function isCellEditable(givens: SudokuGrid, index: number): boolean {
  return givens[index] === 0;
}

export function clueCount(givens: SudokuGrid): number {
  return givens.reduce((count, value) => (value === 0 ? count : count + 1), 0);
}

/**
 * Whether a grid is a completed, rule-valid solution: every row, column, and
 * region holds each digit 1..size exactly once.
 */
export function isCompleteSolution(grid: SudokuGrid, size: SudokuSize): boolean {
  if (grid.length !== size * size) {
    return false;
  }

  const rows = new Array<number>(size).fill(0);
  const columns = new Array<number>(size).fill(0);
  const regions = new Array<number>(size).fill(0);

  for (let index = 0; index < grid.length; index += 1) {
    const value = grid[index] ?? 0;
    if (!Number.isInteger(value) || value < 1 || value > size) {
      return false;
    }
    const bit = 1 << value;
    const row = rowOf(index, size);
    const column = colOf(index, size);
    const region = regionOf(index, size);
    if (
      (rows[row]! & bit) !== 0 ||
      (columns[column]! & bit) !== 0 ||
      (regions[region]! & bit) !== 0
    ) {
      return false;
    }
    rows[row]! |= bit;
    columns[column]! |= bit;
    regions[region]! |= bit;
  }

  return true;
}

/** Every given must sit on the same digit as the stored solution. */
export function givensMatchSolution(givens: SudokuGrid, solution: SudokuGrid): boolean {
  return (
    givens.length === solution.length &&
    givens.every((value, index) => value === 0 || value === solution[index])
  );
}

/** Counts set bits in a bitmask (shared by the solver and generator). */
export function popcount(mask: number): number {
  let count = 0;
  let rest = mask;
  while (rest !== 0) {
    rest &= rest - 1;
    count += 1;
  }
  return count;
}

/**
 * Counts the solutions of a partial grid, stopping as soon as `cap` are found.
 * The default cap of 2 is exactly what a uniqueness proof needs: a returned
 * count of 1 proves the puzzle has a single solution (PRD §6).
 */
export function countSolutions(grid: SudokuGrid, size: SudokuSize, cap = 2): number {
  if (cap < 1 || grid.length !== size * size) {
    return 0;
  }

  const full = (1 << (size + 1)) - 2;
  const rows = new Array<number>(size).fill(0);
  const columns = new Array<number>(size).fill(0);
  const regions = new Array<number>(size).fill(0);
  const empties: number[] = [];

  for (let index = 0; index < grid.length; index += 1) {
    const value = grid[index] ?? 0;
    if (value === 0) {
      empties.push(index);
      continue;
    }
    if (!Number.isInteger(value) || value < 1 || value > size) {
      return 0;
    }
    const bit = 1 << value;
    const row = rowOf(index, size);
    const column = colOf(index, size);
    const region = regionOf(index, size);
    if (
      (rows[row]! & bit) !== 0 ||
      (columns[column]! & bit) !== 0 ||
      (regions[region]! & bit) !== 0
    ) {
      return 0;
    }
    rows[row]! |= bit;
    columns[column]! |= bit;
    regions[region]! |= bit;
  }

  let count = 0;

  // Backtracking over bitmasks, always branching on the empty cell with the
  // fewest candidates (MRV) so invalid grids fail within a few levels.
  const search = (): boolean => {
    if (empties.length === 0) {
      count += 1;
      return count >= cap;
    }

    let bestPosition = -1;
    let bestMask = 0;
    let bestCandidateCount = size + 1;
    for (let position = 0; position < empties.length; position += 1) {
      const index = empties[position]!;
      const mask =
        full &
        ~(
          rows[rowOf(index, size)]! |
          columns[colOf(index, size)]! |
          regions[regionOf(index, size)]!
        );
      const candidateCount = popcount(mask);
      if (candidateCount === 0) {
        return false;
      }
      if (candidateCount < bestCandidateCount) {
        bestCandidateCount = candidateCount;
        bestPosition = position;
        bestMask = mask;
        if (candidateCount === 1) {
          break;
        }
      }
    }

    const index = empties[bestPosition]!;
    const row = rowOf(index, size);
    const column = colOf(index, size);
    const region = regionOf(index, size);
    empties[bestPosition] = empties[empties.length - 1]!;
    empties.pop();

    for (let value = 1; value <= size; value += 1) {
      const bit = 1 << value;
      if ((bestMask & bit) === 0) {
        continue;
      }
      rows[row]! |= bit;
      columns[column]! |= bit;
      regions[region]! |= bit;
      const shouldStop = search();
      rows[row]! &= ~bit;
      columns[column]! &= ~bit;
      regions[region]! &= ~bit;
      if (shouldStop) {
        empties.push(index);
        return true;
      }
    }

    empties.push(index);
    return false;
  };

  search();
  return count;
}

export function hasUniqueSolution(givens: SudokuGrid, size: SudokuSize): boolean {
  return countSolutions(givens, size, 2) === 1;
}

/**
 * Clue-count windows per size and generation difficulty (PRD §6: clue counts
 * scale with size/difficulty). The bank stores no difficulty column, so these
 * windows bound offline generation and bank validation only.
 */
export const SUDOKU_DIFFICULTY_RANGES: Record<
  SudokuSize,
  Record<SudokuDifficulty, { readonly min: number; readonly max: number }>
> = {
  4: { 1: { min: 9, max: 11 }, 2: { min: 7, max: 9 }, 3: { min: 5, max: 7 } },
  6: {
    1: { min: 20, max: 24 },
    2: { min: 16, max: 20 },
    3: { min: 12, max: 16 },
  },
  9: {
    1: { min: 36, max: 44 },
    2: { min: 30, max: 38 },
    3: { min: 24, max: 32 },
  },
};

/** The full clue-count window of a size across every difficulty tier. */
export function sudokuClueCountRange(size: SudokuSize): {
  readonly min: number;
  readonly max: number;
} {
  const tiers = SUDOKU_DIFFICULTY_RANGES[size];
  return {
    min: Math.min(...SUDOKU_DIFFICULTIES.map((tier) => tiers[tier]!.min)),
    max: Math.max(...SUDOKU_DIFFICULTIES.map((tier) => tiers[tier]!.max)),
  };
}

export const sudokuSizeSchema = z.union([z.literal(4), z.literal(6), z.literal(9)]);

const sudokuValuesSchema = z.array(z.number().int());

const sudokuPayloadSchema = z.strictObject({ givens: sudokuValuesSchema });

interface SudokuContentInput {
  readonly size: SudokuSize;
  readonly payload: { readonly givens: readonly number[] };
  readonly solution: readonly number[];
}

function addContentIssues(
  content: SudokuContentInput,
  context: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path?: (string | number)[];
    }) => void;
  },
): void {
  const cellCount = content.size * content.size;
  const givens = content.payload.givens;

  if (givens.length !== cellCount) {
    context.addIssue({
      code: "custom",
      message: `Givens must hold exactly ${cellCount} cells`,
      path: ["payload", "givens"],
    });
  }
  if (content.solution.length !== cellCount) {
    context.addIssue({
      code: "custom",
      message: `Solution must hold exactly ${cellCount} cells`,
      path: ["solution"],
    });
  }
  if (givens.length !== cellCount || content.solution.length !== cellCount) {
    return;
  }

  const invalidGivenCells = givens
    .map((value, index) => ({ value, index }))
    .filter(
      ({ value }) => !Number.isInteger(value) || value < 0 || value > content.size,
    )
    .map(({ index }) => index);
  if (invalidGivenCells.length > 0) {
    context.addIssue({
      code: "custom",
      message: `Givens must be 0..${content.size}; invalid at cell(s) ${invalidGivenCells.slice(0, 5).join(", ")}`,
      path: ["payload", "givens"],
    });
  }

  const invalidSolutionCells = content.solution
    .map((value, index) => ({ value, index }))
    .filter(
      ({ value }) => !Number.isInteger(value) || value < 1 || value > content.size,
    )
    .map(({ index }) => index);
  if (invalidSolutionCells.length > 0) {
    context.addIssue({
      code: "custom",
      message: `Solution digits must be 1..${content.size}; invalid at cell(s) ${invalidSolutionCells.slice(0, 5).join(", ")}`,
      path: ["solution"],
    });
  }

  if (!givensMatchSolution(givens, content.solution)) {
    context.addIssue({
      code: "custom",
      message: "Every given must equal the solution digit at the same cell",
      path: ["payload", "givens"],
    });
  }

  if (!isCompleteSolution(content.solution, content.size)) {
    context.addIssue({
      code: "custom",
      message: "Solution must be a complete, rule-valid grid",
      path: ["solution"],
    });
  }
}

/** Bank puzzle content: the size, its givens, and the stored solution. */
export const sudokuPuzzleContentSchema = z
  .strictObject({
    size: sudokuSizeSchema,
    payload: sudokuPayloadSchema,
    solution: sudokuValuesSchema,
  })
  .superRefine((content, context) => {
    addContentIssues(content, context);
  });

/** A draft-file bank item: content plus its local UUID file identity. */
export const sudokuBankItemSchema = z
  .strictObject({
    id: z.uuid(),
    size: sudokuSizeSchema,
    payload: sudokuPayloadSchema,
    solution: sudokuValuesSchema,
  })
  .superRefine((item, context) => {
    addContentIssues(item, context);
  });

export type SudokuContent = z.infer<typeof sudokuPuzzleContentSchema>;
export type SudokuBankItem = z.infer<typeof sudokuBankItemSchema>;
