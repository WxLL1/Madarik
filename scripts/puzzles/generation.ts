import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { createSeededRandom } from "../../lib/game/daily-bundle";
import { normalizeArabic } from "../../lib/game/normalize";
import type { Difficulty, Puzzle, PuzzleGroup } from "../../lib/game/schemas";
import { shuffle, type RandomSource } from "../../lib/game/shuffle";
import { WORD_CONNECTIONS_GROUP_BANK, type BankGroupEntry } from "./bank";
import { getNormalizedPuzzleWords, puzzleContentSchema } from "./validation";

export const DEFAULT_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

export const DEFAULT_GENERATION_COUNT = 10;

const DIFFICULTY_LEVELS: readonly Difficulty[] = [1, 2, 3, 4];

export type GenerationCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly count: number;
      readonly seed?: string;
      readonly output?: string;
    };

export function parseGenerationCliArgs(args: readonly string[]): GenerationCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      count: { type: "string" },
      seed: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const count =
    values.count === undefined ? DEFAULT_GENERATION_COUNT : Number(values.count);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error("--count must be a positive integer.");
  }

  const seed = values.seed?.trim();
  if (seed !== undefined && seed.length === 0) {
    throw new Error("--seed must be non-empty when provided.");
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    count,
    seed: seed === undefined || seed.length === 0 ? undefined : seed,
    output: output === undefined ? undefined : path.resolve(output),
  };
}

async function readDraft(directory: string, fileName: string): Promise<Puzzle> {
  const filePath = path.join(directory, fileName);
  try {
    const input: unknown = JSON.parse(await readFile(filePath, "utf8"));
    return puzzleContentSchema.parse(input);
  } catch (error) {
    throw new Error(`Invalid existing puzzle draft: ${filePath}`, { cause: error });
  }
}

/** Reads only valid puzzle JSON files; non-JSON editor files are ignored. */
export async function readExistingDrafts(directory: string): Promise<Puzzle[]> {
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
  return Promise.all(jsonFileNames.map((fileName) => readDraft(directory, fileName)));
}

function getNormalizedGroupWords(group: PuzzleGroup): string[] {
  return group.words.map((word) => normalizeArabic(word));
}

function stripDomain({ label, difficulty, words }: BankGroupEntry): PuzzleGroup {
  return {
    label,
    difficulty,
    words: [...words],
  };
}

/**
 * Picks four bank groups (difficulties 1..4) with distinct semantic domains
 * using backtracking so domain collisions are avoided whenever possible.
 */
function pickFourDistinctDomainGroups(
  pools: ReadonlyMap<Difficulty, readonly BankGroupEntry[]>,
  usedDomains: Set<string>,
  tierIndex: number,
  chosen: BankGroupEntry[],
): boolean {
  if (tierIndex === DIFFICULTY_LEVELS.length) {
    return true;
  }

  const difficulty = DIFFICULTY_LEVELS[tierIndex]!;
  const candidates = pools.get(difficulty) ?? [];

  for (const candidate of candidates) {
    if (usedDomains.has(candidate.domain)) {
      continue;
    }
    usedDomains.add(candidate.domain);
    chosen.push(candidate);
    if (pickFourDistinctDomainGroups(pools, usedDomains, tierIndex + 1, chosen)) {
      return true;
    }
    chosen.pop();
    usedDomains.delete(candidate.domain);
  }

  return false;
}

export interface GeneratePuzzleDraftsOptions {
  readonly count: number;
  readonly seed?: string;
  readonly outputDirectory?: string;
  readonly groupBank?: readonly BankGroupEntry[];
  readonly random?: RandomSource;
}

/**
 * Deterministically assembles `count` unique Word Connections puzzles from the
 * curated offline group bank without touching any external AI service, excludes
 * words already present in `outputDirectory`, and writes `<uuid>.json` files
 * only after every requested puzzle succeeds validation.
 */
export async function generatePuzzleDrafts({
  count,
  seed,
  outputDirectory = DEFAULT_DRAFT_DIRECTORY,
  groupBank = WORD_CONNECTIONS_GROUP_BANK,
  random = seed !== undefined ? createSeededRandom(seed) : Math.random,
}: GeneratePuzzleDraftsOptions): Promise<string[]> {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error("count must be a positive integer.");
  }

  const existingDrafts = await readExistingDrafts(outputDirectory);
  const usedIds = new Set(existingDrafts.map((puzzle) => puzzle.id));
  const usedWords = new Set(existingDrafts.flatMap(getNormalizedPuzzleWords));

  const pools = new Map<Difficulty, BankGroupEntry[]>(
    DIFFICULTY_LEVELS.map((difficulty) => [difficulty, []]),
  );

  for (const entry of groupBank) {
    const normalized = getNormalizedGroupWords(entry);
    if (
      new Set(normalized).size !== 4 ||
      normalized.some((word) => usedWords.has(word))
    ) {
      continue;
    }
    pools.get(entry.difficulty)?.push(entry);
  }

  for (const difficulty of DIFFICULTY_LEVELS) {
    const shuffled = shuffle(pools.get(difficulty) ?? [], random);
    pools.set(difficulty, shuffled);
  }

  const drafts: Puzzle[] = [];
  for (let index = 0; index < count; index += 1) {
    const chosen: BankGroupEntry[] = [];
    const found = pickFourDistinctDomainGroups(pools, new Set(), 0, chosen);
    if (!found) {
      throw new Error(
        `Insufficient non-colliding groups in the question bank to assemble ${count} puzzle(s) (assembled ${drafts.length}).`,
      );
    }

    let id = randomUUID();
    while (usedIds.has(id)) {
      id = randomUUID();
    }
    usedIds.add(id);

    const candidate = puzzleContentSchema.parse({
      id,
      type: "word_connections",
      groups: chosen.map(stripDomain),
    });

    for (const entry of chosen) {
      const normalizedSet = new Set(getNormalizedGroupWords(entry));
      for (const word of normalizedSet) {
        usedWords.add(word);
      }
      // Remove the chosen group and any sibling group sharing a normalized word.
      for (const difficulty of DIFFICULTY_LEVELS) {
        pools.set(
          difficulty,
          (pools.get(difficulty) ?? []).filter(
            (item) =>
              item !== entry &&
              getNormalizedGroupWords(item).every((word) => !usedWords.has(word)),
          ),
        );
      }
    }

    drafts.push(candidate);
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
