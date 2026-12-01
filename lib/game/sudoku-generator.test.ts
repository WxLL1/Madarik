import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import type { RandomSource } from "./shuffle";
import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_DIFFICULTY_RANGES,
  SUDOKU_SIZES,
  clueCount,
  countSolutions,
  givensMatchSolution,
  hasUniqueSolution,
  isCompleteSolution,
  type SudokuDifficulty,
  type SudokuSize,
} from "./sudoku";
import {
  MAX_SUDOKU_GENERATION_ATTEMPTS,
  createSudokuCandidate,
  digUniqueHoles,
  generateSolvedGrid,
  generateUniqueSudoku,
} from "./sudoku-generator";

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("lib/game/sudoku-generator purity", () => {
  it("contains no node:* built-in imports", () => {
    const sourcePath = fileURLToPath(new URL("./sudoku-generator.ts", import.meta.url));
    const source = readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/["']node:/);
  });
});

describe("generateSolvedGrid", () => {
  it("produces rule-valid solutions for 4×4, 6×6, and 9×9", () => {
    for (const size of SUDOKU_SIZES) {
      const solution = generateSolvedGrid(size, createSeededRandom(size * 17));
      expect(solution).toHaveLength(size * size);
      expect(isCompleteSolution(solution, size)).toBe(true);
    }
  });

  it("is deterministic for a fixed random source", () => {
    for (const size of SUDOKU_SIZES) {
      const first = generateSolvedGrid(size, createSeededRandom(42 + size));
      const second = generateSolvedGrid(size, createSeededRandom(42 + size));
      expect(first).toEqual(second);
    }
  });
});

describe("digUniqueHoles", () => {
  it("preserves a unique solution and respects the clue floor", () => {
    const solution = generateSolvedGrid(4, createSeededRandom(7));
    const givens = digUniqueHoles(solution, 4, 8, createSeededRandom(7));
    expect(clueCount(givens)).toBeGreaterThanOrEqual(8);
    expect(countSolutions(givens, 4, 2)).toBe(1);
    expect(givensMatchSolution(givens, solution)).toBe(true);
  });

  it("rejects mismatched solution lengths and invalid clue floors", () => {
    expect(() => digUniqueHoles([1, 2, 3], 4, 5, createSeededRandom(1))).toThrow(
      RangeError,
    );
    const valid = generateSolvedGrid(4, createSeededRandom(1));
    expect(() => digUniqueHoles(valid, 4, -1, createSeededRandom(1))).toThrow(
      RangeError,
    );
    expect(() => digUniqueHoles(valid, 4, 17, createSeededRandom(1))).toThrow(
      RangeError,
    );
  });
});

describe("createSudokuCandidate", () => {
  it("returns unique puzzles inside the tier clue-count window", () => {
    for (const size of SUDOKU_SIZES) {
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        const candidate = createSudokuCandidate(
          size,
          difficulty,
          createSeededRandom(size * 100 + difficulty),
        );
        if (candidate === null) {
          continue;
        }
        const range = SUDOKU_DIFFICULTY_RANGES[size][difficulty]!;
        expect(candidate.clueTotal).toBe(clueCount(candidate.givens));
        expect(candidate.clueTotal).toBeGreaterThanOrEqual(range.min);
        expect(candidate.clueTotal).toBeLessThanOrEqual(range.max);
        expect(countSolutions(candidate.givens, size, 2)).toBe(1);
        expect(isCompleteSolution(candidate.solution, size)).toBe(true);
        expect(givensMatchSolution(candidate.givens, candidate.solution)).toBe(true);
      }
    }
  });
});

describe("generateUniqueSudoku", () => {
  it("proves uniqueness and clue-count windows across all sizes and difficulties", () => {
    expect(MAX_SUDOKU_GENERATION_ATTEMPTS).toBeGreaterThanOrEqual(10);

    for (const size of SUDOKU_SIZES) {
      for (const difficulty of SUDOKU_DIFFICULTIES) {
        const puzzle = generateUniqueSudoku(
          size,
          difficulty,
          createSeededRandom(size * 31 + difficulty),
        );
        const range = SUDOKU_DIFFICULTY_RANGES[size][difficulty]!;

        expect(puzzle.size).toBe(size);
        expect(puzzle.difficulty).toBe(difficulty);
        expect(puzzle.givens).toHaveLength(size * size);
        expect(puzzle.solution).toHaveLength(size * size);
        expect(puzzle.clueTotal).toBe(clueCount(puzzle.givens));
        expect(puzzle.clueTotal).toBeGreaterThanOrEqual(range.min);
        expect(puzzle.clueTotal).toBeLessThanOrEqual(range.max);
        expect(isCompleteSolution(puzzle.solution, size)).toBe(true);
        expect(givensMatchSolution(puzzle.givens, puzzle.solution)).toBe(true);
        expect(countSolutions(puzzle.givens, size, 2)).toBe(1);
        expect(hasUniqueSolution(puzzle.givens, size)).toBe(true);
      }
    }
  });

  it("is deterministic for a fixed random source and varies across seeds", () => {
    for (const size of SUDOKU_SIZES) {
      const first = generateUniqueSudoku(
        size,
        undefined,
        createSeededRandom(900 + size),
      );
      const second = generateUniqueSudoku(
        size,
        undefined,
        createSeededRandom(900 + size),
      );
      const different = generateUniqueSudoku(
        size,
        undefined,
        createSeededRandom(1900 + size),
      );

      expect(first).toEqual(second);
      expect(different.solution).not.toEqual(first.solution);
    }
  });

  it("diversifies across difficulties 1–3 when difficulty is omitted", () => {
    const random = createSeededRandom(2026);
    const seen = new Set<SudokuDifficulty>();

    for (let index = 0; index < 36; index += 1) {
      const puzzle = generateUniqueSudoku(4, undefined, random);
      seen.add(puzzle.difficulty);
      expect(countSolutions(puzzle.givens, 4, 2)).toBe(1);
    }

    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("rejects invalid size, difficulty, and out-of-range random sources", () => {
    expect(() =>
      generateUniqueSudoku(5 as SudokuSize, 1, createSeededRandom(1)),
    ).toThrow(RangeError);
    expect(() =>
      generateUniqueSudoku(4, 4 as SudokuDifficulty, createSeededRandom(1)),
    ).toThrow(RangeError);
    expect(() => generateUniqueSudoku(4, undefined, () => 1)).toThrow(RangeError);
    expect(() => generateUniqueSudoku(4, undefined, () => -0.1)).toThrow(RangeError);
    expect(() => generateUniqueSudoku(4, undefined, () => Number.NaN)).toThrow(
      RangeError,
    );
  });

  it("generates puzzles fast enough for instant API responses across 4×4, 6×6, and 9×9", () => {
    const random = createSeededRandom(777);
    const sampleCounts: ReadonlyArray<readonly [SudokuSize, number, number]> = [
      [4, 20, 500],
      [6, 20, 500],
      [9, 10, 1_500],
    ];

    for (const [size, count, maxBatchMs] of sampleCounts) {
      const startedAt = performance.now();
      for (let index = 0; index < count; index += 1) {
        const puzzle = generateUniqueSudoku(size, undefined, random);
        expect(countSolutions(puzzle.givens, size, 2)).toBe(1);
      }
      const elapsedMs = performance.now() - startedAt;
      expect(elapsedMs).toBeLessThan(maxBatchMs);
    }
  });
});
