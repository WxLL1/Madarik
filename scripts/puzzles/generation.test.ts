import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import { validatePuzzle } from "../../lib/game/validate-puzzle";
import { WORD_CONNECTIONS_GROUP_BANK, type BankGroupEntry } from "./bank";
import {
  DEFAULT_GENERATION_COUNT,
  generatePuzzleDrafts,
  parseGenerationCliArgs,
} from "./generation";
import { validatePuzzlePath } from "./validation";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/puzzles/.tmp-generation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

function createSampleBank(puzzleCount: number): BankGroupEntry[] {
  const entries: BankGroupEntry[] = [];
  for (let i = 0; i < puzzleCount; i += 1) {
    for (const difficulty of [1, 2, 3, 4] as const) {
      entries.push({
        domain: `domain_${i}_${difficulty}`,
        difficulty,
        label: `مجموعة ${i + 1}-${difficulty}`,
        words: [1, 2, 3, 4].map((w) => `كلمة_${i}_${difficulty}_${w}`),
      });
    }
  }
  return entries;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("parseGenerationCliArgs", () => {
  it("parses count, seed, and output directory with sensible defaults", () => {
    expect(parseGenerationCliArgs([])).toEqual({
      help: false,
      count: DEFAULT_GENERATION_COUNT,
      seed: undefined,
      output: undefined,
    });
    expect(
      parseGenerationCliArgs([
        "--count",
        "5",
        "--seed",
        "bank-2026",
        "--output",
        "staging",
      ]),
    ).toEqual({
      help: false,
      count: 5,
      seed: "bank-2026",
      output: path.resolve("staging"),
    });
    expect(parseGenerationCliArgs(["--help"])).toEqual({ help: true });
  });

  it.each([
    ["--count", "0"],
    ["--count", "-2"],
    ["--count", "abc"],
    ["--seed", "   "],
    ["--output", "   "],
  ])("rejects invalid arguments: %s", (...args) => {
    expect(() => parseGenerationCliArgs(args)).toThrow();
  });
});

describe("generatePuzzleDrafts", () => {
  it("assembles unique validated puzzles offline from the curated group bank", async () => {
    const directory = await createTemporaryDirectory();

    const filePaths = await generatePuzzleDrafts({
      count: 15,
      seed: "deterministic-test",
      outputDirectory: directory,
      groupBank: WORD_CONNECTIONS_GROUP_BANK,
    });

    expect(filePaths).toHaveLength(15);

    const files = (await readdir(directory)).filter((file) => file.endsWith(".json"));
    expect(files).toHaveLength(15);
    for (const filePath of filePaths) {
      const draft: unknown = JSON.parse(await readFile(filePath, "utf8"));
      expect(validatePuzzle(draft)).toEqual(draft);
      expect(draft).not.toHaveProperty("status");
    }

    const report = await validatePuzzlePath(directory);
    expect(report.issues).toEqual([]);
    expect(report.puzzles).toHaveLength(15);
  });

  it("produces deterministic group selections for a given seed", async () => {
    const firstDir = await createTemporaryDirectory();
    const secondDir = await createTemporaryDirectory();
    const sampleBank = createSampleBank(6);

    const firstPaths = await generatePuzzleDrafts({
      count: 4,
      seed: "same-seed",
      outputDirectory: firstDir,
      groupBank: sampleBank,
    });
    const secondPaths = await generatePuzzleDrafts({
      count: 4,
      seed: "same-seed",
      outputDirectory: secondDir,
      groupBank: sampleBank,
    });

    const firstGroups = await Promise.all(
      firstPaths.map(
        async (filePath) =>
          (JSON.parse(await readFile(filePath, "utf8")) as Puzzle).groups,
      ),
    );
    const secondGroups = await Promise.all(
      secondPaths.map(
        async (filePath) =>
          (JSON.parse(await readFile(filePath, "utf8")) as Puzzle).groups,
      ),
    );

    expect(firstGroups).toEqual(secondGroups);
  });

  it("excludes bank groups whose normalized words collide with existing drafts", async () => {
    const directory = await createTemporaryDirectory();
    const bank = createSampleBank(2);
    const existing: Puzzle = {
      id: "00000000-0000-4000-8000-000000000001",
      type: "word_connections",
      groups: [1, 2, 3, 4].map((difficulty) => ({
        label: `سابق ${difficulty}`,
        difficulty: difficulty as 1 | 2 | 3 | 4,
        words:
          difficulty === 1
            ? ["كلمة_0_1_1", "مختلف1", "مختلف2", "مختلف3"]
            : [1, 2, 3, 4].map((w) => `مختلف_${difficulty}_${w}`),
      })),
    };
    await writeFile(
      path.join(directory, `${existing.id}.json`),
      JSON.stringify(existing),
      "utf8",
    );

    const filePaths = await generatePuzzleDrafts({
      count: 1,
      seed: "collision-guard",
      outputDirectory: directory,
      groupBank: bank,
    });

    expect(filePaths).toHaveLength(1);
    const created = JSON.parse(await readFile(filePaths[0]!, "utf8")) as Puzzle;
    expect(created.groups[0]!.words).not.toContain("كلمة_0_1_1");
    expect((await validatePuzzlePath(directory)).issues).toEqual([]);
  });

  it("throws before writing any file when the bank has insufficient unique groups", async () => {
    const directory = await createTemporaryDirectory();
    const smallBank = createSampleBank(2);

    await expect(
      generatePuzzleDrafts({
        count: 3,
        seed: "too-many",
        outputDirectory: directory,
        groupBank: smallBank,
      }),
    ).rejects.toThrow("Insufficient non-colliding groups");

    expect(await readdir(directory)).toEqual([]);
  });

  it("avoids picking two groups from the same domain inside one puzzle", async () => {
    const directory = await createTemporaryDirectory();
    const bank: BankGroupEntry[] = [
      {
        domain: "shared",
        difficulty: 1,
        label: "أ1",
        words: ["أ11", "أ12", "أ13", "أ14"],
      },
      {
        domain: "other1",
        difficulty: 1,
        label: "ب1",
        words: ["ب11", "ب12", "ب13", "ب14"],
      },
      {
        domain: "shared",
        difficulty: 2,
        label: "أ2",
        words: ["أ21", "أ22", "أ23", "أ24"],
      },
      {
        domain: "other2",
        difficulty: 2,
        label: "ب2",
        words: ["ب21", "ب22", "ب23", "ب24"],
      },
      {
        domain: "other3",
        difficulty: 3,
        label: "ج3",
        words: ["ج31", "ج32", "ج33", "ج34"],
      },
      {
        domain: "other4",
        difficulty: 4,
        label: "د4",
        words: ["د41", "د42", "د43", "د44"],
      },
    ];

    const filePaths = await generatePuzzleDrafts({
      count: 1,
      seed: "domain-check",
      outputDirectory: directory,
      groupBank: bank,
    });

    const created = JSON.parse(await readFile(filePaths[0]!, "utf8")) as Puzzle;
    const chosenLabels = created.groups.map((g) => g.label);
    expect(chosenLabels.includes("أ1") && chosenLabels.includes("أ2")).toBe(false);
  });
});
