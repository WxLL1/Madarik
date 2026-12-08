export const SUDOKU_SIZES = [4, 6, 9] as const;

export type SudokuSize = (typeof SUDOKU_SIZES)[number];

/**
 * A flat size² grid of digits. 0 marks an empty cell; the givens grid and the
 * completed solution share this representation (PRD §7 sudoku_puzzles payload).
 */
export type SudokuGrid = readonly number[];

export interface BoxGeometry {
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

/** Precomputed row, column, and region cell-index units per Sudoku grid size. */
export const SUDOKU_UNITS: Readonly<
  Record<SudokuSize, readonly (readonly number[])[]>
> = {
  4: buildUnits(4),
  6: buildUnits(6),
  9: buildUnits(9),
};

/**
 * Live conflict check (PRD §5.12): the indices of every filled cell that
 * duplicates a value within its row, column, or region. Fixed cells can be
 * part of a conflict too; the caller decides how to present each index.
 */
export function findConflicts(grid: SudokuGrid, size: SudokuSize): readonly number[] {
  const conflicts = new Set<number>();

  for (const unit of SUDOKU_UNITS[size]) {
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
