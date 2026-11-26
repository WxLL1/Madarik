import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";

import { normalizeArabic } from "../../lib/game/normalize";
import {
  difficultySchema,
  groupSchema,
  type Difficulty,
  type Puzzle,
} from "../../lib/game/schemas";
import { PUZZLE_BATCH_SIZE } from "./prompt";
import { getNormalizedPuzzleWords, puzzleContentSchema } from "./validation";

export const DEFAULT_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

/**
 * The model authors content only. Identifiers are assigned locally so a batch
 * can never fail — or collide — because of invented or repeated UUIDs.
 */
const generatedPuzzleWireSchema = z.object({
  type: z.literal("word_connections"),
  groups: z.array(groupSchema).length(4),
});

const generatedBatchSchema = z.object({
  puzzles: z.array(generatedPuzzleWireSchema).length(PUZZLE_BATCH_SIZE),
});

/**
 * Carries the normalized words of a rejected candidate so the next attempt can
 * ban them. The words were never written, so banning all of them only forces
 * genuinely different content; it never silently repairs a puzzle.
 */
export class GeneratedBatchValidationError extends Error {
  constructor(
    message: string,
    readonly normalizedWords: readonly string[],
  ) {
    super(message);
    this.name = "GeneratedBatchValidationError";
  }
}

export type GenerationCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly count: number;
      readonly difficulty: Difficulty;
      readonly output?: string;
      readonly theme?: string;
    };

export function parseGenerationCliArgs(args: readonly string[]): GenerationCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      count: { type: "string" },
      difficulty: { type: "string" },
      output: { type: "string" },
      theme: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const count = Number(values.count);
  if (
    !Number.isSafeInteger(count) ||
    count < PUZZLE_BATCH_SIZE ||
    count % PUZZLE_BATCH_SIZE !== 0
  ) {
    throw new Error(
      `--count is required and must be a positive multiple of ${PUZZLE_BATCH_SIZE}.`,
    );
  }

  const difficulty = difficultySchema.safeParse(Number(values.difficulty));
  if (!difficulty.success) {
    throw new Error("--difficulty is required and must be one of 1, 2, 3, 4.");
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  const theme = values.theme?.trim();
  if (theme !== undefined && theme.length === 0) {
    throw new Error("--theme must be non-empty authoring guidance when provided.");
  }

  return {
    help: false,
    count,
    difficulty: difficulty.data,
    output: output === undefined ? undefined : path.resolve(output),
    theme: theme === undefined || theme.length === 0 ? undefined : theme,
  };
}

export interface PuzzleBatchRequest {
  readonly difficulty: Difficulty;
  readonly existingNormalizedWords: readonly string[];
  /** Optional broad authoring theme used to diversify offline batches. */
  readonly theme?: string;
  /** One-based attempt for the same fixed batch. */
  readonly attempt: number;
}

export interface GeneratePuzzleDraftsOptions extends Pick<
  PuzzleBatchRequest,
  "difficulty" | "theme"
> {
  readonly count: number;
  readonly outputDirectory?: string;
  readonly requestBatch: (request: PuzzleBatchRequest) => Promise<unknown>;
}

export type GeneratedPuzzleCandidate =
  | { readonly ok: true; readonly puzzle: Puzzle }
  | { readonly ok: false; readonly error: GeneratedBatchValidationError };

/**
 * Parses the fixed ten-item wire batch and validates every puzzle separately.
 * A bad item never contaminates good siblings, but it is never repaired: its
 * normalized words are banned so a replacement must be authored afresh.
 */
export function parseGeneratedPuzzleCandidates(
  input: unknown,
): GeneratedPuzzleCandidate[] {
  const parsed = generatedBatchSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      `Generated puzzle batch failed validation:\n${z.prettifyError(parsed.error)}`,
    );
  }

  return parsed.data.puzzles.map((wirePuzzle, index) => {
    const candidate = {
      id: randomUUID(),
      type: wirePuzzle.type,
      groups: wirePuzzle.groups,
    };
    const validated = puzzleContentSchema.safeParse(candidate);
    if (!validated.success) {
      const normalizedWords = wirePuzzle.groups.flatMap((group) =>
        group.words.map((word) => normalizeArabic(word)),
      );
      return {
        ok: false,
        error: new GeneratedBatchValidationError(
          `Generated puzzle ${index + 1} failed validation:\n${z.prettifyError(validated.error)}`,
          normalizedWords,
        ),
      };
    }
    return { ok: true, puzzle: validated.data };
  });
}

/** Strict helper for callers that need all ten candidates to be valid. */
export function parseGeneratedPuzzleBatch(input: unknown): Puzzle[] {
  const candidates = parseGeneratedPuzzleCandidates(input);
  const firstFailure = candidates.find((candidate) => !candidate.ok);
  if (firstFailure && !firstFailure.ok) {
    throw firstFailure.error;
  }
  return candidates.flatMap((candidate) => (candidate.ok ? [candidate.puzzle] : []));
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

/** A rejected candidate is retried with its offending words added to exclusions. */
const BATCH_ATTEMPTS = 3;

interface CandidateSelection {
  readonly puzzles: readonly Puzzle[];
  readonly rejectedWords: readonly string[];
  readonly message: string;
}

/**
 * Keeps only whole valid puzzles that are unique. Bad or colliding candidates
 * are discarded untouched — words are never deleted to force a puzzle to pass.
 */
function selectUniquePuzzles(
  candidates: readonly GeneratedPuzzleCandidate[],
  maxCount: number,
  usedIds: ReadonlySet<string>,
  usedWords: ReadonlySet<string>,
): CandidateSelection {
  const puzzles: Puzzle[] = [];
  const batchWords = new Set<string>();
  const rejectedWords = new Set<string>();
  let message = "No valid puzzle candidates were generated.";

  for (const candidate of candidates) {
    if (puzzles.length >= maxCount) {
      break;
    }

    if (!candidate.ok) {
      for (const word of candidate.error.normalizedWords) {
        rejectedWords.add(word);
      }
      message = candidate.error.message;
      continue;
    }

    const puzzle = candidate.puzzle;
    if (usedIds.has(puzzle.id)) {
      message = `Generated puzzle repeats an existing UUID: ${puzzle.id}`;
      continue;
    }

    const words = getNormalizedPuzzleWords(puzzle);
    const collisions = words.filter(
      (word) => usedWords.has(word) || batchWords.has(word),
    );
    if (collisions.length > 0) {
      for (const word of collisions) {
        rejectedWords.add(word);
      }
      message = `Generated puzzle candidate repeats normalized word(s): ${collisions.join(", ")}`;
      continue;
    }

    for (const word of words) {
      batchWords.add(word);
    }
    puzzles.push(puzzle);
  }

  return {
    puzzles,
    rejectedWords: [...rejectedWords].sort(),
    message,
  };
}

/**
 * Requests one fixed ten-puzzle batch and can accept a valid subset. If no
 * candidate survives, it retries with the offending words banned. Collisions
 * are never repaired by deleting words: rejected puzzles are replaced whole.
 */
async function requestValidBatch({
  difficulty,
  theme,
  requestBatch,
  usedIds,
  usedWords,
  retryExclusions,
  maxCount,
}: {
  readonly difficulty: Difficulty;
  readonly theme?: string;
  readonly requestBatch: GeneratePuzzleDraftsOptions["requestBatch"];
  readonly usedIds: ReadonlySet<string>;
  readonly usedWords: ReadonlySet<string>;
  readonly retryExclusions: Set<string>;
  readonly maxCount: number;
}): Promise<readonly Puzzle[]> {
  let lastError = new Error("Puzzle batch was not generated.");

  for (let attempt = 1; attempt <= BATCH_ATTEMPTS; attempt += 1) {
    const rawBatch = await requestBatch({
      difficulty,
      theme,
      existingNormalizedWords: [...usedWords, ...retryExclusions].sort(),
      attempt,
    });

    let candidates: readonly GeneratedPuzzleCandidate[];
    try {
      candidates = parseGeneratedPuzzleCandidates(rawBatch);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      continue;
    }

    const selection = selectUniquePuzzles(candidates, maxCount, usedIds, usedWords);
    for (const word of selection.rejectedWords) {
      retryExclusions.add(word);
    }

    if (selection.puzzles.length > 0) {
      return selection.puzzles;
    }
    lastError = new Error(selection.message);
  }

  throw new Error(`${lastError.message} (gave up after ${BATCH_ATTEMPTS} attempts)`);
}

/**
 * Generates the requested number of whole, valid, globally unique puzzles and
 * writes them only after every batch has succeeded.
 */
export async function generatePuzzleDrafts({
  count,
  difficulty,
  theme,
  requestBatch,
  outputDirectory = DEFAULT_DRAFT_DIRECTORY,
}: GeneratePuzzleDraftsOptions): Promise<string[]> {
  const existingDrafts = await readExistingDrafts(outputDirectory);
  const usedIds = new Set(existingDrafts.map((puzzle) => puzzle.id));
  const usedWords = new Set(existingDrafts.flatMap(getNormalizedPuzzleWords));
  const retryExclusions = new Set<string>();
  const drafts: Puzzle[] = [];

  while (drafts.length < count) {
    const batch = await requestValidBatch({
      difficulty,
      theme,
      requestBatch,
      usedIds,
      usedWords,
      retryExclusions,
      maxCount: count - drafts.length,
    });

    for (const puzzle of batch) {
      usedIds.add(puzzle.id);
      for (const word of getNormalizedPuzzleWords(puzzle)) {
        usedWords.add(word);
      }
      drafts.push(puzzle);
    }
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
