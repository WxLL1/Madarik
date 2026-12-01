import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  SUDOKU_DIFFICULTIES,
  SUDOKU_SIZES,
  sudokuBankItemSchema,
  type SudokuBankItem,
  type SudokuDifficulty,
  type SudokuSize,
} from "../../lib/game/sudoku";
import {
  createSudokuCandidate,
  digUniqueHoles,
  generateSolvedGrid,
  type SudokuCandidate,
} from "../../lib/game/sudoku-generator";
import type { RandomSource } from "../../lib/game/shuffle";

export {
  createSudokuCandidate,
  digUniqueHoles,
  generateSolvedGrid,
  type SudokuCandidate,
};

export const DEFAULT_SUDOKU_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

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
