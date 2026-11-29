import { readFileSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  givensMatchSolution,
  hasUniqueSolution,
  isCompleteSolution,
  clueCount,
  sudokuBankItemSchema,
  SUDOKU_DIFFICULTY_RANGES,
  type SudokuSize,
} from "../../lib/game/sudoku";
import type { RandomSource } from "../../lib/game/shuffle";
import {
  createSudokuCandidate,
  digUniqueHoles,
  generateSolvedGrid,
  generateSudokuDrafts,
  parseGenerationCliArgs,
} from "./generation";

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readDraft(directory: string, fileName: string) {
  return sudokuBankItemSchema.parse(
    JSON.parse(readFileSync(path.join(directory, fileName), "utf8")),
  );
}

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/sudoku/.tmp-generation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("generateSolvedGrid", () => {
  it("produces a rule-valid solution for every size", () => {
    for (const size of [4, 6, 9] as const) {
      const solution = generateSolvedGrid(size, createSeededRandom(size));
      expect(isCompleteSolution(solution, size)).toBe(true);
    }
  });

  it("is deterministic for a fixed random source", () => {
    const first = generateSolvedGrid(4, createSeededRandom(42));
    const second = generateSolvedGrid(4, createSeededRandom(42));
    expect(first).toEqual(second);
  });
});

describe("digUniqueHoles", () => {
  it("never breaks uniqueness and stops at the difficulty floor", () => {
    const solution = generateSolvedGrid(4, createSeededRandom(7));
    const givens = digUniqueHoles(solution, 4, 8, createSeededRandom(7));
    expect(clueCount(givens)).toBeGreaterThanOrEqual(8);
    expect(hasUniqueSolution(givens, 4)).toBe(true);
  });

  it("stops cleanly when uniqueness blocks further removal", () => {
    const solution = generateSolvedGrid(6, createSeededRandom(11));
    const givens = digUniqueHoles(solution, 6, 2, createSeededRandom(11));
    expect(clueCount(givens)).toBeGreaterThanOrEqual(2);
    expect(hasUniqueSolution(givens, 6)).toBe(true);
  });
});

describe("createSudokuCandidate", () => {
  it("lands inside the tier's clue-count window", () => {
    for (const [size, difficulty] of [
      [4, 2],
      [6, 2],
      [9, 1],
    ] as const) {
      const candidateSize = size as SudokuSize;
      const candidate = createSudokuCandidate(
        candidateSize,
        difficulty,
        createSeededRandom(size * 100),
      );
      if (!candidate) {
        continue;
      }
      const range = SUDOKU_DIFFICULTY_RANGES[candidateSize][difficulty]!;
      expect(candidate.clueTotal).toBeGreaterThanOrEqual(range.min);
      expect(candidate.clueTotal).toBeLessThanOrEqual(range.max);
      expect(hasUniqueSolution(candidate.givens, candidateSize)).toBe(true);
      expect(givensMatchSolution(candidate.givens, candidate.solution)).toBe(true);
    }
  });
});

describe("generateSudokuDrafts", () => {
  it("writes one valid UUID-named draft per requested puzzle", async () => {
    const directory = await createTemporaryDirectory();
    const filePaths = await generateSudokuDrafts({
      size: 4,
      difficulty: 2,
      count: 2,
      outputDirectory: directory,
      random: createSeededRandom(101),
    });

    expect(filePaths).toHaveLength(2);
    const fileNames = (await readdir(directory)).sort();
    expect(fileNames).toHaveLength(2);

    const items = fileNames.map((fileName) => readDraft(directory, fileName));
    expect(new Set(items.map((item) => item.id)).size).toBe(2);
    for (const item of items) {
      expect(item.size).toBe(4);
      expect(clueCount(item.payload.givens)).toBeGreaterThanOrEqual(7);
      expect(clueCount(item.payload.givens)).toBeLessThanOrEqual(9);
      expect(hasUniqueSolution(item.payload.givens, 4)).toBe(true);
    }
  });

  it("never duplicates banked content across runs", async () => {
    const directory = await createTemporaryDirectory();
    await generateSudokuDrafts({
      size: 4,
      difficulty: 2,
      count: 1,
      outputDirectory: directory,
      random: createSeededRandom(202),
    });
    await generateSudokuDrafts({
      size: 4,
      difficulty: 2,
      count: 1,
      outputDirectory: directory,
      random: createSeededRandom(202),
    });

    const fileNames = (await readdir(directory)).sort();
    expect(fileNames).toHaveLength(2);
    const solutions = fileNames.map(
      (fileName) => readDraft(directory, fileName).solution,
    );
    expect(new Set(solutions.map((solution) => solution.join(","))).size).toBe(2);
  });

  it("generates 6×6 and 9×9 puzzles", async () => {
    const directory = await createTemporaryDirectory();
    await generateSudokuDrafts({
      size: 6,
      difficulty: 2,
      count: 1,
      outputDirectory: directory,
      random: createSeededRandom(303),
    });
    await generateSudokuDrafts({
      size: 9,
      difficulty: 1,
      count: 1,
      outputDirectory: directory,
      random: createSeededRandom(304),
    });

    const fileNames = (await readdir(directory)).sort();
    expect(fileNames).toHaveLength(2);
    const sizes = fileNames.map((fileName) => readDraft(directory, fileName).size);
    expect(sizes.sort()).toEqual([6, 9]);
  });
});

describe("parseGenerationCliArgs", () => {
  it("parses size, count, difficulty, and output", () => {
    expect(
      parseGenerationCliArgs(["--size", "6", "--count", "5", "--difficulty", "3"]),
    ).toEqual({ help: false, size: 6, count: 5, difficulty: 3, output: undefined });

    const withOutput = parseGenerationCliArgs([
      "--size",
      "4",
      "--count",
      "1",
      "--difficulty",
      "1",
      "--output",
      "out",
    ]);
    expect(withOutput.help).toBe(false);
    if (!withOutput.help) {
      expect(withOutput.output).toBe(path.resolve("out"));
    }
  });

  it("rejects missing or invalid options", () => {
    expect(() => parseGenerationCliArgs(["--count", "1", "--difficulty", "1"])).toThrow(
      "--size",
    );
    expect(() =>
      parseGenerationCliArgs(["--size", "4", "--count", "0", "--difficulty", "1"]),
    ).toThrow("--count");
    expect(() =>
      parseGenerationCliArgs(["--size", "4", "--count", "1", "--difficulty", "4"]),
    ).toThrow("--difficulty");
  });

  it("returns help without requiring options", () => {
    expect(parseGenerationCliArgs(["--help"])).toEqual({ help: true });
  });
});
