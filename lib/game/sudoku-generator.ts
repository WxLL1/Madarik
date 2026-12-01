import { shuffle, type RandomSource } from "./shuffle";
import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_DIFFICULTY_RANGES,
  SUDOKU_SIZES,
  clueCount,
  colOf,
  countSolutions,
  popcount,
  regionOf,
  rowOf,
  type SudokuDifficulty,
  type SudokuGrid,
  type SudokuSize,
} from "./sudoku";

/** Maximum candidate attempts before giving up on unique-puzzle generation. */
export const MAX_SUDOKU_GENERATION_ATTEMPTS = 50;

export interface SudokuCandidate {
  readonly solution: number[];
  readonly givens: number[];
  readonly clueTotal: number;
}

export interface GeneratedSudoku {
  readonly size: SudokuSize;
  readonly difficulty: SudokuDifficulty;
  readonly givens: number[];
  readonly solution: number[];
  readonly clueTotal: number;
}

function assertValidSudokuSize(size: SudokuSize): SudokuSize {
  if (!SUDOKU_SIZES.includes(size)) {
    throw new RangeError(`Sudoku size must be one of ${SUDOKU_SIZES.join(", ")}.`);
  }
  return size;
}

function assertValidSudokuDifficulty(difficulty: SudokuDifficulty): SudokuDifficulty {
  if (!SUDOKU_DIFFICULTIES.includes(difficulty)) {
    throw new RangeError(
      `Sudoku difficulty must be one of ${SUDOKU_DIFFICULTIES.join(", ")}.`,
    );
  }
  return difficulty;
}

function pickSudokuDifficulty(random: RandomSource): SudokuDifficulty {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Random source must return a finite number in [0, 1).");
  }
  const index = Math.floor(value * SUDOKU_DIFFICULTIES.length);
  return SUDOKU_DIFFICULTIES[index]!;
}

/**
 * Fills an empty grid by randomized backtracking, always branching on the
 * empty cell with the fewest candidates. The result is a rule-valid solution.
 */
export function generateSolvedGrid(
  size: SudokuSize,
  random: RandomSource = Math.random,
): number[] {
  assertValidSudokuSize(size);
  const cellCount = size * size;
  const full = (1 << (size + 1)) - 2;
  const rows = new Array<number>(size).fill(0);
  const columns = new Array<number>(size).fill(0);
  const regions = new Array<number>(size).fill(0);
  const grid = new Array<number>(cellCount).fill(0);

  const fill = (): boolean => {
    let bestIndex = -1;
    let bestMask = 0;
    let bestCandidateCount = size + 1;

    for (let index = 0; index < cellCount; index += 1) {
      if (grid[index] !== 0) {
        continue;
      }
      const row = rowOf(index, size);
      const column = colOf(index, size);
      const region = regionOf(index, size);
      const mask = full & ~(rows[row]! | columns[column]! | regions[region]!);
      const candidateCount = popcount(mask);
      if (candidateCount === 0) {
        return false;
      }
      if (candidateCount < bestCandidateCount) {
        bestCandidateCount = candidateCount;
        bestIndex = index;
        bestMask = mask;
        if (candidateCount === 1) {
          break;
        }
      }
    }

    if (bestIndex === -1) {
      return true;
    }

    const row = rowOf(bestIndex, size);
    const column = colOf(bestIndex, size);
    const region = regionOf(bestIndex, size);

    const candidates: number[] = [];
    for (let value = 1; value <= size; value += 1) {
      if ((bestMask & (1 << value)) !== 0) {
        candidates.push(value);
      }
    }

    for (const value of shuffle(candidates, random)) {
      const bit = 1 << value;
      rows[row]! |= bit;
      columns[column]! |= bit;
      regions[region]! |= bit;
      grid[bestIndex] = value;

      if (fill()) {
        return true;
      }

      rows[row]! &= ~bit;
      columns[column]! &= ~bit;
      regions[region]! &= ~bit;
      grid[bestIndex] = 0;
    }

    return false;
  };

  if (!fill()) {
    throw new Error("Unable to generate a solved sudoku grid.");
  }
  return grid;
}

/**
 * Removes cells in a random order while the puzzle keeps exactly one solution
 * (solver count = 1 after every removal), until the difficulty floor is
 * reached or no further removal preserves uniqueness.
 */
export function digUniqueHoles(
  solution: SudokuGrid,
  size: SudokuSize,
  floor: number,
  random: RandomSource = Math.random,
): number[] {
  assertValidSudokuSize(size);
  const expectedCells = size * size;
  if (solution.length !== expectedCells) {
    throw new RangeError(
      `Sudoku solution must hold exactly ${expectedCells} cells for size ${size}.`,
    );
  }
  if (!Number.isSafeInteger(floor) || floor < 0 || floor > expectedCells) {
    throw new RangeError(
      `Sudoku clue floor must be an integer between 0 and ${expectedCells}.`,
    );
  }

  const puzzle = [...solution];
  let clues = puzzle.length;

  for (const index of shuffle([...puzzle.keys()], random)) {
    if (clues <= floor) {
      break;
    }
    const saved = puzzle[index]!;
    puzzle[index] = 0;
    if (countSolutions(puzzle, size, 2) === 1) {
      clues -= 1;
    } else {
      puzzle[index] = saved;
    }
  }

  return puzzle;
}

/**
 * One puzzle candidate for a size and difficulty tier, or null when
 * uniqueness blocked digging past the tier's ceiling (the caller retries with
 * a fresh grid; candidates are never repaired).
 */
export function createSudokuCandidate(
  size: SudokuSize,
  difficulty: SudokuDifficulty,
  random: RandomSource = Math.random,
): SudokuCandidate | null {
  assertValidSudokuSize(size);
  assertValidSudokuDifficulty(difficulty);
  const range = SUDOKU_DIFFICULTY_RANGES[size][difficulty]!;
  const solution = generateSolvedGrid(size, random);
  const givens = digUniqueHoles(solution, size, range.min, random);
  const clueTotal = clueCount(givens);
  if (clueTotal > range.max) {
    return null;
  }
  return { solution, givens, clueTotal };
}

/**
 * Generates a unique-solution Sudoku puzzle for runtime serving (PRD §5.12),
 * diversifying difficulty across 1–3 when omitted and explicitly proving
 * `countSolutions(givens, size, 2) === 1` within a bounded attempt limit.
 */
export function generateUniqueSudoku(
  size: SudokuSize,
  difficulty?: SudokuDifficulty,
  random: RandomSource = Math.random,
): GeneratedSudoku {
  assertValidSudokuSize(size);
  const targetDifficulty =
    difficulty === undefined
      ? pickSudokuDifficulty(random)
      : assertValidSudokuDifficulty(difficulty);

  for (let attempt = 0; attempt < MAX_SUDOKU_GENERATION_ATTEMPTS; attempt += 1) {
    const candidate = createSudokuCandidate(size, targetDifficulty, random);
    if (candidate !== null && countSolutions(candidate.givens, size, 2) === 1) {
      return {
        size,
        difficulty: targetDifficulty,
        givens: candidate.givens,
        solution: candidate.solution,
        clueTotal: candidate.clueTotal,
      };
    }
  }

  throw new Error(
    `Unable to generate a unique ${size}×${size} sudoku puzzle (difficulty ${targetDifficulty}) within ${MAX_SUDOKU_GENERATION_ATTEMPTS} attempts.`,
  );
}
