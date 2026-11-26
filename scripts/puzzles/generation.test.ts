import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { validatePuzzle } from "../../lib/game/validate-puzzle";
import type { Puzzle } from "../../lib/game/schemas";
import {
  generatePuzzleDrafts,
  parseGeneratedPuzzleBatch,
  parseGenerationCliArgs,
} from "./generation";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/puzzles/.tmp-generation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

function createPuzzle(index: number): Puzzle {
  return {
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `كلمة${index}_${difficulty}_${word}`),
    })),
  };
}

function createBatch(startIndex: number): Puzzle[] {
  return Array.from({ length: 10 }, (_, offset) => createPuzzle(startIndex + offset));
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("parseGenerationCliArgs", () => {
  it("parses count and overall authoring difficulty", () => {
    expect(parseGenerationCliArgs(["--count", "20", "--difficulty", "3"])).toEqual({
      help: false,
      count: 20,
      difficulty: 3,
      output: undefined,
      theme: undefined,
    });
    expect(parseGenerationCliArgs(["--help"])).toEqual({ help: true });
  });

  it("accepts an optional resolved output directory", () => {
    expect(
      parseGenerationCliArgs([
        "--count",
        "10",
        "--difficulty",
        "2",
        "--output",
        "staging",
      ]),
    ).toEqual({
      help: false,
      count: 10,
      difficulty: 2,
      output: path.resolve("staging"),
      theme: undefined,
    });
    expect(() =>
      parseGenerationCliArgs(["--count", "10", "--difficulty", "2", "--output", "  "]),
    ).toThrow("--output must be a non-empty");
  });

  it("accepts optional non-empty authoring theme guidance", () => {
    expect(
      parseGenerationCliArgs([
        "--count",
        "10",
        "--difficulty",
        "3",
        "--theme",
        "علوم الفضاء",
      ]),
    ).toEqual({
      help: false,
      count: 10,
      difficulty: 3,
      output: undefined,
      theme: "علوم الفضاء",
    });
    expect(() =>
      parseGenerationCliArgs(["--count", "10", "--difficulty", "3", "--theme", "  "]),
    ).toThrow("--theme must be non-empty");
  });

  it.each([
    ["--difficulty", "3"],
    ["--count", "0", "--difficulty", "3"],
    ["--count", "12", "--difficulty", "3"],
    ["--count", "10"],
    ["--count", "10", "--difficulty", "5"],
  ])("rejects invalid arguments: %s", (...args) => {
    expect(() => parseGenerationCliArgs(args)).toThrow();
  });
});

describe("generatePuzzleDrafts", () => {
  it("writes valid draft files in batches and excludes earlier normalized words", async () => {
    const directory = await createTemporaryDirectory();
    const capturedRequests: string[][] = [];

    const filePaths = await generatePuzzleDrafts({
      count: 20,
      difficulty: 2,
      outputDirectory: directory,
      requestBatch: async ({ difficulty, theme, existingNormalizedWords }) => {
        expect(difficulty).toBe(2);
        expect(theme).toBeUndefined();
        capturedRequests.push([...existingNormalizedWords]);
        return {
          puzzles: createBatch(capturedRequests.length === 1 ? 0 : 10).map(
            ({ type, groups }) => ({ type, groups }),
          ),
        };
      },
    });

    expect(filePaths).toHaveLength(20);
    expect(capturedRequests[0]).toEqual([]);
    expect(capturedRequests[1]).toHaveLength(160);
    expect(capturedRequests[1]).toContain("كلمه0_1_1");

    const files = (await readdir(directory)).filter((file) => file.endsWith(".json"));
    expect(files).toHaveLength(20);
    for (const filePath of filePaths) {
      const draft: unknown = JSON.parse(await readFile(filePath, "utf8"));
      expect(validatePuzzle(draft)).toEqual(draft);
      expect(draft).not.toHaveProperty("status");
    }
  });

  it("gives up after bounded retries when no new unique puzzle survives", async () => {
    const directory = await createTemporaryDirectory();
    const existing = createPuzzle(0);
    existing.groups[0]!.words[0] = "أسد";
    await writeFile(
      path.join(directory, `${existing.id}.json`),
      JSON.stringify(existing),
      "utf8",
    );
    const generated = createBatch(1);
    generated[0]!.groups[0]!.words[0] = "اسد";
    const requestBatch = vi.fn(async () => ({
      puzzles: generated.map(({ type, groups }) => ({ type, groups })),
    }));

    await expect(
      generatePuzzleDrafts({
        count: 10,
        difficulty: 4,
        outputDirectory: directory,
        requestBatch,
      }),
    ).rejects.toThrow("repeats normalized word(s):");

    expect(requestBatch).toHaveBeenCalledTimes(4);
    expect(await readdir(directory)).toEqual([`${existing.id}.json`]);
  });

  it("retries a colliding batch with the offending word excluded", async () => {
    const directory = await createTemporaryDirectory();
    const colliding = createBatch(0);
    colliding[1]!.groups[0]!.words[0] = colliding[0]!.groups[0]!.words[0];
    const clean = createBatch(1);
    const capturedRequests: string[][] = [];

    const filePaths = await generatePuzzleDrafts({
      count: 10,
      difficulty: 2,
      outputDirectory: directory,
      requestBatch: async ({ existingNormalizedWords }) => {
        capturedRequests.push([...existingNormalizedWords]);
        const batch = capturedRequests.length === 1 ? colliding : clean;
        return {
          puzzles: batch.map(({ type, groups }) => ({ type, groups })),
        };
      },
    });

    expect(filePaths).toHaveLength(10);
    expect(capturedRequests).toHaveLength(2);
    expect(capturedRequests[0]).toEqual([]);
    expect(capturedRequests[1]).toContain("كلمه0_1_1");
  });

  it("bans every word of an invalid candidate before retrying", async () => {
    const directory = await createTemporaryDirectory();
    const invalid = createBatch(0);
    invalid[0]!.groups[3]!.words[2] = "أسد";
    invalid[0]!.groups[1]!.words[2] = "اسد";
    const clean = createBatch(1);
    const capturedRequests: string[][] = [];

    const filePaths = await generatePuzzleDrafts({
      count: 10,
      difficulty: 3,
      outputDirectory: directory,
      requestBatch: async ({ existingNormalizedWords }) => {
        capturedRequests.push([...existingNormalizedWords]);
        const batch = capturedRequests.length === 1 ? invalid : clean;
        return {
          puzzles: batch.map(({ type, groups }) => ({ type, groups })),
        };
      },
    });

    expect(filePaths).toHaveLength(10);
    expect(capturedRequests).toHaveLength(2);
    expect(capturedRequests[0]).toEqual([]);
    expect(capturedRequests[1]).toContain("اسد");
  });

  it("rejects wrong batch sizes before writing", async () => {
    const directory = await createTemporaryDirectory();

    await expect(
      generatePuzzleDrafts({
        count: 10,
        difficulty: 1,
        outputDirectory: directory,
        requestBatch: async () => ({
          puzzles: createBatch(0)
            .slice(0, 9)
            .map(({ type, groups }) => ({ type, groups })),
        }),
      }),
    ).rejects.toThrow();
    expect(await readdir(directory)).toEqual([]);
  });
});

describe("parseGeneratedPuzzleBatch", () => {
  it("assigns a fresh local UUID to every generated puzzle", () => {
    const batch = parseGeneratedPuzzleBatch({
      puzzles: createBatch(0).map(({ type, groups }) => ({ type, groups })),
    });

    expect(batch).toHaveLength(10);
    const ids = batch.map((puzzle) => puzzle.id);
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
    for (const puzzle of batch) {
      expect(() => validatePuzzle(puzzle)).not.toThrow();
    }
  });

  it("requires each batch puzzle to keep difficulty levels in order", () => {
    const batch = createBatch(0);
    [batch[0]!.groups[0]!.difficulty, batch[0]!.groups[1]!.difficulty] = [
      batch[0]!.groups[1]!.difficulty,
      batch[0]!.groups[0]!.difficulty,
    ];

    expect(() =>
      parseGeneratedPuzzleBatch({
        puzzles: batch.map(({ type, groups }) => ({ type, groups })),
      }),
    ).toThrow("Groups must use difficulties 1, 2, 3, 4 in order");
  });
});
