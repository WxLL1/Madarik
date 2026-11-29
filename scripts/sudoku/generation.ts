import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_DIFFICULTY_RANGES,
  SUDOKU_SIZES,
  boxDimensions,
  clueCount,
  countSolutions,
  sudokuBankItemSchema,
  type SudokuBankItem,
  type SudokuDifficulty,
  type SudokuGrid,
  type SudokuSize,
} from "../../lib/game/sudoku";
import { shuffle, type RandomSource } from "../../lib/game/shuffle";

export const DEFAULT_SUDOKU_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

function popcount(mask: number): number {
  let count = 0;
  let rest = mask;
  while (rest !== 0) {
    rest &= rest - 1;
    count += 1;
  }
  return count;
}

/**
 * Fills an empty grid by randomized backtracking, always branching on the
 * empty cell with the fewest candidates. The result is a rule-valid solution.
 */
export function generateSolvedGrid(size: SudokuSize, random: RandomSource): number[] {
  const cellCount = size * size;
  const full = (1 << (size + 1)) - 2;
  const rows = new Array<number>(size).fill(0);
  const columns = new Array<number>(size).fill(0);
  const regions = new Array<number>(size).fill(0);
  const grid = new Array<number>(cellCount).fill(0);
  const { boxRows, boxCols } = boxDimensions(size);

  const fill = (): boolean => {
    let bestIndex = -1;
    let bestMask = 0;
    let bestCandidateCount = size + 1;

    for (let index = 0; index < cellCount; index += 1) {
      if (grid[index] !== 0) {
        continue;
      }
      const row = Math.floor(index / size);
      const column = index % size;
      const region =
        Math.floor(row / boxRows) * (size / boxCols) + Math.floor(column / boxCols);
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

    const row = Math.floor(bestIndex / size);
    const column = bestIndex % size;
    const region =
      Math.floor(row / boxRows) * (size / boxCols) + Math.floor(column / boxCols);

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
  random: RandomSource,
): number[] {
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

export interface SudokuCandidate {
  readonly solution: number[];
  readonly givens: number[];
  readonly clueTotal: number;
}

/**
 * One offline puzzle candidate for a size and difficulty tier, or null when
 * uniqueness blocked digging past the tier's ceiling (the caller retries with
 * a fresh grid; candidates are never repaired).
 */
export function createSudokuCandidate(
  size: SudokuSize,
  difficulty: SudokuDifficulty,
  random: RandomSource,
): SudokuCandidate | null {
  const range = SUDOKU_DIFFICULTY_RANGES[size][difficulty]!;
  const solution = generateSolvedGrid(size, random);
  const givens = digUniqueHoles(solution, size, range.min, random);
  const clueTotal = clueCount(givens);
  if (clueTotal > range.max) {
    return null;
  }
  return { solution, givens, clueTotal };
}

function solutionFingerprint(item: Pick<SudokuBankItem, "size" | "solution">): string {
  return JSON.stringify([item.size, item.solution]);
}

function givensFingerprint(item: SudokuBankItem): string {
  return JSON.stringify([item.size, item.payload.givens]);
}

async function readExistingDrafts(directory: string): Promise<SudokuBankItem[]> {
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
    jsonFileNames.map(async (fileName): Promise<SudokuBankItem> => {
      const filePath = path.join(directory, fileName);
      try {
        const input: unknown = JSON.parse(await readFile(filePath, "utf8"));
        return sudokuBankItemSchema.parse(input);
      } catch (error) {
        throw new Error(`Invalid existing sudoku draft: ${filePath}`, {
          cause: error,
        });
      }
    }),
  );
}

/** Bounded retries per finished puzzle; uniqueness may block aggressive digs. */
const MAX_TOTAL_ATTEMPTS_FACTOR = 25;

export interface GenerateSudokuDraftsOptions {
  readonly size: SudokuSize;
  readonly difficulty: SudokuDifficulty;
  readonly count: number;
  readonly outputDirectory?: string;
  readonly random?: RandomSource;
}

/**
 * Generates whole, unique-solution puzzles offline and writes one UUID-named
 * JSON draft per puzzle only after every candidate has passed the shared
 * validation contract. Existing drafts are never overwritten or duplicated.
 */
export async function generateSudokuDrafts({
  size,
  difficulty,
  count,
  outputDirectory = DEFAULT_SUDOKU_DRAFT_DIRECTORY,
  random = Math.random,
}: GenerateSudokuDraftsOptions): Promise<string[]> {
  const existingDrafts = await readExistingDrafts(outputDirectory);
  const usedSolutions = new Set(existingDrafts.map(solutionFingerprint));
  const usedGivens = new Set(existingDrafts.map(givensFingerprint));

  const drafts: SudokuBankItem[] = [];
  const maxAttempts = count * MAX_TOTAL_ATTEMPTS_FACTOR + MAX_TOTAL_ATTEMPTS_FACTOR;

  for (let attempt = 0; drafts.length < count && attempt < maxAttempts; attempt += 1) {
    const candidate = createSudokuCandidate(size, difficulty, random);
    if (!candidate) {
      continue;
    }

    const givensKey = JSON.stringify([size, candidate.givens]);
    const solutionKey = JSON.stringify([size, candidate.solution]);
    if (usedSolutions.has(solutionKey) || usedGivens.has(givensKey)) {
      continue;
    }

    const candidateItem = {
      id: randomUUID(),
      size,
      payload: { givens: candidate.givens },
      solution: candidate.solution,
    };
    const validated = sudokuBankItemSchema.safeParse(candidateItem);
    if (!validated.success) {
      throw new Error(
        `Generated sudoku candidate failed validation:\n${validated.error.message}`,
      );
    }

    usedSolutions.add(solutionKey);
    usedGivens.add(givensKey);
    drafts.push(validated.data);
  }

  if (drafts.length < count) {
    throw new Error(
      `Only generated ${drafts.length} of ${count} requested ${size}×${size} puzzles after ${maxAttempts} attempts; the uniqueness constraint blocked the rest.`,
    );
  }

  await mkdir(outputDirectory, { recursive: true });
  const filePaths: string[] = [];
  for (const draft of drafts) {
    const filePath = path.join(outputDirectory, `${draft.id}.json`);
    await writeFile(filePath, `${JSON.stringify(draft, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    filePaths.push(filePath);
  }
  return filePaths;
}

export type GenerationCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly size: SudokuSize;
      readonly count: number;
      readonly difficulty: SudokuDifficulty;
      readonly output?: string;
    };

export function parseGenerationCliArgs(args: readonly string[]): GenerationCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      size: { type: "string" },
      count: { type: "string" },
      difficulty: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const size = SUDOKU_SIZES.find((candidate) => String(candidate) === values.size);
  if (!size) {
    throw new Error("--size is required and must be one of 4, 6, 9.");
  }

  const count = Number(values.count);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error("--count is required and must be a positive integer.");
  }

  const difficulty = SUDOKU_DIFFICULTIES.find(
    (candidate) => String(candidate) === values.difficulty,
  );
  if (!difficulty) {
    throw new Error("--difficulty is required and must be one of 1, 2, 3.");
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    size,
    count,
    difficulty,
    output: output === undefined ? undefined : path.resolve(output),
  };
}
