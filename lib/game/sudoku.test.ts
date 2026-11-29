import { describe, expect, it } from "vitest";

import {
  SUDOKU_DIFFICULTY_RANGES,
  SUDOKU_SIZES,
  boxDimensions,
  clueCount,
  countSolutions,
  findConflicts,
  givensMatchSolution,
  hasUniqueSolution,
  isCellEditable,
  isCompleteSolution,
  regionOf,
  sudokuBankItemSchema,
  sudokuClueCountRange,
  sudokuPuzzleContentSchema,
} from "./sudoku";

const SIZE_4_SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

/** Eight forced givens whose empty cells are all single-candidate fills. */
const SIZE_4_GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];

/** Four scattered givens leave plenty of room for alternative solutions. */
const SIZE_4_AMBIGUOUS = [1, 0, 0, 0, 0, 4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1];

/** The canonical band-pattern 9×9 solution: rows, columns, and boxes hold 1..9. */
function buildSize9Solution(): number[] {
  const grid: number[] = [];
  for (let row = 0; row < 9; row += 1) {
    for (let column = 0; column < 9; column += 1) {
      grid.push((((row % 3) * 3 + Math.floor(row / 3) + column) % 9) + 1);
    }
  }
  return grid;
}

describe("sudoku geometry", () => {
  it("uses classic rectangular regions per size", () => {
    expect(boxDimensions(4)).toEqual({ boxRows: 2, boxCols: 2 });
    expect(boxDimensions(6)).toEqual({ boxRows: 2, boxCols: 3 });
    expect(boxDimensions(9)).toEqual({ boxRows: 3, boxCols: 3 });
  });

  it("maps flat indices to size regions", () => {
    expect(regionOf(0, 6)).toBe(0);
    expect(regionOf(3, 6)).toBe(1);
    expect(regionOf(15, 6)).toBe(3);
    expect(regionOf(35, 6)).toBe(5);
    expect(regionOf(40, 9)).toBe(4);
  });

  it("produces conflict-free band-pattern solutions for every size", () => {
    for (const size of SUDOKU_SIZES) {
      const { boxRows, boxCols } = boxDimensions(size);
      const complete = Array.from({ length: size * size }, (_, index) => {
        const row = Math.floor(index / size);
        const column = index % size;
        return (
          (((row % boxRows) * boxCols + Math.floor(row / boxRows) + column) % size) + 1
        );
      });
      expect(isCompleteSolution(complete, size)).toBe(true);
      expect(findConflicts(complete, size)).toEqual([]);
    }
  });
});

describe("findConflicts", () => {
  it("returns no conflicts for an empty or solved grid", () => {
    expect(findConflicts(new Array(16).fill(0), 4)).toEqual([]);
    expect(findConflicts(SIZE_4_SOLUTION, 4)).toEqual([]);
  });

  it("marks both duplicates in a row", () => {
    const grid = [...SIZE_4_GIVENS];
    grid[1] = 1; // row 0 now holds 1 twice (index 0 and 1).
    expect(findConflicts(grid, 4)).toEqual([0, 1]);
  });

  it("marks duplicates across a column and a region", () => {
    const grid = [...SIZE_4_SOLUTION];
    grid[5] = grid[13]!; // col 1: value 2 now twice.
    expect(findConflicts(grid, 4)).toContain(5);
    expect(findConflicts(grid, 4)).toContain(13);

    const regionGrid = [...SIZE_4_SOLUTION];
    regionGrid[2] = 2; // cell 2 now duplicates its row (1), column (14), and region (7).
    expect(findConflicts(regionGrid, 4)).toEqual([1, 2, 7, 14]);
  });

  it("marks every cell of a multi-way duplication", () => {
    const grid = new Array(16).fill(0);
    grid[0] = 3;
    grid[1] = 3;
    grid[2] = 3;
    expect(findConflicts(grid, 4)).toEqual([0, 1, 2]);
  });
});

describe("givens vs editable cells", () => {
  it("treats only zero cells as editable", () => {
    expect(isCellEditable(SIZE_4_GIVENS, 0)).toBe(false);
    expect(isCellEditable(SIZE_4_GIVENS, 1)).toBe(true);
    expect(isCellEditable(SIZE_4_GIVENS, 15)).toBe(false);
  });

  it("counts givens", () => {
    expect(clueCount(SIZE_4_GIVENS)).toBe(8);
    expect(clueCount(new Array(16).fill(0))).toBe(0);
  });
});

describe("isCompleteSolution", () => {
  it("accepts rule-valid completed grids", () => {
    expect(isCompleteSolution(SIZE_4_SOLUTION, 4)).toBe(true);
    expect(isCompleteSolution(buildSize9Solution(), 9)).toBe(true);
  });

  it("rejects incomplete or rule-breaking grids", () => {
    expect(isCompleteSolution(SIZE_4_GIVENS, 4)).toBe(false);
    expect(isCompleteSolution([1, 2, 3, 4], 4)).toBe(false);

    const broken = [...SIZE_4_SOLUTION];
    broken[0] = 2;
    expect(isCompleteSolution(broken, 4)).toBe(false);

    expect(isCompleteSolution([0, 1, 2, 3, 4], 4)).toBe(false);
  });
});

describe("givensMatchSolution", () => {
  it("accepts givens lifted from the solution and rejects overrides", () => {
    expect(givensMatchSolution(SIZE_4_GIVENS, SIZE_4_SOLUTION)).toBe(true);
    expect(givensMatchSolution(SIZE_4_SOLUTION, SIZE_4_SOLUTION)).toBe(true);

    const overridden = [...SIZE_4_GIVENS];
    overridden[0] = 2;
    expect(givensMatchSolution(overridden, SIZE_4_SOLUTION)).toBe(false);
    expect(givensMatchSolution([1, 0], SIZE_4_SOLUTION)).toBe(false);
  });
});

describe("countSolutions", () => {
  it("counts zero for conflicting or malformed grids", () => {
    const conflicting = [...SIZE_4_GIVENS];
    conflicting[1] = 1;
    expect(countSolutions(conflicting, 4)).toBe(0);
    expect(countSolutions([1, 2, 3], 4)).toBe(0);
    expect(countSolutions([1, 2, 3, 4], 4)).toBe(0);
  });

  it("proves uniqueness with count 1 and flags ambiguity at cap 2", () => {
    expect(countSolutions(SIZE_4_GIVENS, 4)).toBe(1);
    expect(hasUniqueSolution(SIZE_4_GIVENS, 4)).toBe(true);
    expect(countSolutions(SIZE_4_AMBIGUOUS, 4)).toBe(2);
    expect(hasUniqueSolution(SIZE_4_AMBIGUOUS, 4)).toBe(false);
  });

  it("caps the search instead of enumerating every solution", () => {
    expect(countSolutions(new Array(16).fill(0), 4, 2)).toBe(2);
    expect(countSolutions(new Array(16).fill(0), 4, 1)).toBe(1);
  });

  it("treats a complete grid as its single solution", () => {
    expect(countSolutions(SIZE_4_SOLUTION, 4)).toBe(1);
    const size9 = buildSize9Solution();
    expect(countSolutions(size9, 9)).toBe(1);
    const oneEmpty = [...size9];
    oneEmpty[40] = 0;
    expect(countSolutions(oneEmpty, 9)).toBe(1);
  });
});

describe("difficulty clue-count windows", () => {
  it("tightens the clue floor as difficulty rises", () => {
    for (const size of SUDOKU_SIZES) {
      const tiers = SUDOKU_DIFFICULTY_RANGES[size];
      expect(tiers[3]!.min).toBeLessThan(tiers[2]!.min);
      expect(tiers[2]!.min).toBeLessThan(tiers[1]!.min);
      for (const tier of [1, 2, 3] as const) {
        expect(tiers[tier]!.min).toBeLessThanOrEqual(tiers[tier]!.max);
        expect(tiers[tier]!.max).toBeLessThan(size * size);
      }
    }
  });

  it("spans the union window per size", () => {
    expect(sudokuClueCountRange(4)).toEqual({ min: 5, max: 11 });
    expect(sudokuClueCountRange(6)).toEqual({ min: 12, max: 24 });
    expect(sudokuClueCountRange(9)).toEqual({ min: 24, max: 44 });
  });
});

describe("sudokuPuzzleContentSchema", () => {
  it("accepts content whose givens sit on the stored solution", () => {
    expect(
      sudokuPuzzleContentSchema.safeParse({
        size: 4,
        payload: { givens: SIZE_4_GIVENS },
        solution: SIZE_4_SOLUTION,
      }).success,
    ).toBe(true);
  });

  it("rejects wrong lengths, out-of-range digits, and broken solutions", () => {
    const base = {
      size: 4,
      payload: { givens: SIZE_4_GIVENS },
      solution: SIZE_4_SOLUTION,
    };

    expect(
      sudokuPuzzleContentSchema.safeParse({
        ...base,
        solution: [...base.solution.slice(1)],
      }).success,
    ).toBe(false);

    const offGrid = { ...base, payload: { givens: [...base.payload.givens] } };
    offGrid.payload.givens[0] = 9;
    expect(sudokuPuzzleContentSchema.safeParse(offGrid).success).toBe(false);

    const brokenSolution = { ...base, solution: [...base.solution] };
    brokenSolution.solution[0] = 0;
    expect(sudokuPuzzleContentSchema.safeParse(brokenSolution).success).toBe(false);

    const duplicateSolution = { ...base, solution: [...base.solution] };
    duplicateSolution.solution[1] = duplicateSolution.solution[0]!;
    expect(sudokuPuzzleContentSchema.safeParse(duplicateSolution).success).toBe(false);

    const overridden = { ...base, payload: { givens: [...base.payload.givens] } };
    overridden.payload.givens[2] = 4;
    expect(sudokuPuzzleContentSchema.safeParse(overridden).success).toBe(false);
  });

  it("rejects unsupported sizes", () => {
    expect(
      sudokuPuzzleContentSchema.safeParse({
        size: 5,
        payload: { givens: [] },
        solution: [],
      }).success,
    ).toBe(false);
  });
});

describe("sudokuBankItemSchema", () => {
  it("accepts a full draft item and rejects unknown or missing fields", () => {
    const item = {
      id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de431",
      size: 4,
      payload: { givens: SIZE_4_GIVENS },
      solution: SIZE_4_SOLUTION,
    };
    expect(sudokuBankItemSchema.safeParse(item).success).toBe(true);
    expect(sudokuBankItemSchema.safeParse({ ...item, extra: true }).success).toBe(
      false,
    );
    expect(
      sudokuBankItemSchema.safeParse({
        size: item.size,
        payload: item.payload,
        solution: item.solution,
      }).success,
    ).toBe(false);
  });
});
