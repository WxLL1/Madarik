import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  LOGIC_CLUE_COUNT_RANGES,
  allCluesHold,
  checkSolution,
  countSolutions,
  hasUniqueSolution,
  logicBankItemSchema,
  type LogicBankItem,
} from "../../lib/game/logic-grid";
import { buildPlaceholderCategories, buildScaffoldTemplate } from "./scaffold";
import {
  buildSkeletonDraft,
  createSeededRandom,
  enumerateTrueRelations,
  formatBatchSkeletonGuides,
  formatRelationDescription,
  formatSkeletonGuide,
  generateLogicSkeletons,
  generateMinimalRelationSet,
  generateUnusedSolutions,
  logicSolutionFingerprint,
  parseSkeletonCliArgs,
  readExistingLogicSolutions,
} from "./skeleton-generator";
import { createLogicValidationReport } from "./validation";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/logic-grid/.tmp-skeleton-"),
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

describe("enumerateTrueRelations", () => {
  it("enumerates all canonical true relations without symmetric duplicates", () => {
    const solution3 = [
      [0, 1, 2],
      [2, 0, 1],
    ];
    const rel3 = enumerateTrueRelations(3, solution3);
    expect(rel3).toHaveLength(27);
    expect(
      allCluesHold(
        rel3.map((relation) => ({ relation })),
        solution3,
      ),
    ).toBe(true);
    for (const relation of rel3) {
      if (relation.kind === "together" || relation.kind === "apart") {
        expect(relation.categoryA).toBeLessThan(relation.categoryB);
      }
    }

    const solution4 = [
      [1, 3, 0, 2],
      [0, 2, 3, 1],
      [2, 0, 1, 3],
    ];
    const rel4 = enumerateTrueRelations(4, solution4);
    expect(rel4).toHaveLength(96);
    expect(
      allCluesHold(
        rel4.map((relation) => ({ relation })),
        solution4,
      ),
    ).toBe(true);
    for (const relation of rel4) {
      if (relation.kind === "together" || relation.kind === "apart") {
        expect(relation.categoryA).toBeLessThan(relation.categoryB);
      }
    }
  });
});

describe("generateUnusedSolutions", () => {
  it("generates unique solutions excluding used fingerprints", () => {
    const used = new Set<string>([
      logicSolutionFingerprint(3, [
        [0, 1, 2],
        [0, 1, 2],
      ]),
    ]);

    const generated = generateUnusedSolutions(3, 35, used, createSeededRandom(123));
    expect(generated).toHaveLength(35);

    const seen = new Set(used);
    for (const solution of generated) {
      const fp = logicSolutionFingerprint(3, solution);
      expect(seen.has(fp)).toBe(false);
      seen.add(fp);
    }
    expect(seen.size).toBe(36);
  });

  it("throws when requesting more than the 36 possible 3x3 solutions", () => {
    const used = new Set<string>([
      logicSolutionFingerprint(3, [
        [0, 1, 2],
        [0, 1, 2],
      ]),
    ]);

    expect(() => generateUnusedSolutions(3, 36, used, createSeededRandom(1))).toThrow(
      "Only 35 unused 3×3 solution grid(s) remain out of 36",
    );
  });

  it("generates distinct 4x4 solutions deterministically for a seed", () => {
    const first = generateUnusedSolutions(4, 12, new Set(), createSeededRandom(77));
    const second = generateUnusedSolutions(4, 12, new Set(), createSeededRandom(77));
    expect(first).toEqual(second);

    const fingerprints = new Set(
      first.map((solution) => logicSolutionFingerprint(4, solution)),
    );
    expect(fingerprints.size).toBe(12);
  });
});

describe("generateMinimalRelationSet", () => {
  it("produces strictly minimal, unique-solution relation sets for 3x3 and 4x4", () => {
    for (const size of [3, 4] as const) {
      const solutions = generateUnusedSolutions(
        size,
        6,
        new Set(),
        createSeededRandom(size * 101),
      );
      const range = LOGIC_CLUE_COUNT_RANGES[size]!;
      const observedKinds = new Set<string>();

      for (const [index, solution] of solutions.entries()) {
        const relations = generateMinimalRelationSet(
          size,
          solution,
          createSeededRandom(size * 1000 + index),
        );

        expect(relations.length).toBeGreaterThanOrEqual(range.min);
        expect(relations.length).toBeLessThanOrEqual(range.max);

        const clues = relations.map((relation) => ({ relation }));
        expect(checkSolution({ size, payload: { clues }, solution })).toBe(true);
        expect(countSolutions({ size, clues }, 2)).toBe(1);

        // Removing any single relation must destroy uniqueness (no redundant clues).
        for (let removeIndex = 0; removeIndex < clues.length; removeIndex += 1) {
          const reduced = clues.filter((_, position) => position !== removeIndex);
          expect(hasUniqueSolution({ size, clues: reduced })).toBe(false);
        }

        for (const relation of relations) {
          observedKinds.add(relation.kind);
        }
      }

      expect(observedKinds.size).toBeGreaterThanOrEqual(3);
    }
  });

  it("is deterministic for a fixed RandomSource", () => {
    const solution = [
      [2, 0, 3, 1],
      [1, 3, 0, 2],
      [3, 1, 2, 0],
    ];
    const first = generateMinimalRelationSet(4, solution, createSeededRandom(2026));
    const second = generateMinimalRelationSet(4, solution, createSeededRandom(2026));
    expect(first).toEqual(second);
  });
});

describe("human-readable relation guides", () => {
  it("describes all four relation kinds with names and exact indices", () => {
    const categories = buildPlaceholderCategories(4);

    expect(
      formatRelationDescription(
        { kind: "is", category: 1, item: 2, primary: 3 },
        categories,
      ),
    ).toContain("«عنصر 2-3» (الفئة 2، cat=1, item=2) يرتبط بـ «الشخص الرابع»");

    expect(
      formatRelationDescription(
        { kind: "isNot", category: 2, item: 0, primary: 1 },
        categories,
      ),
    ).toContain("«عنصر 3-1» (الفئة 3، cat=2, item=0) لا يرتبط بـ «الشخص الثاني»");

    expect(
      formatRelationDescription(
        { kind: "together", categoryA: 1, itemA: 1, categoryB: 3, itemB: 2 },
        categories,
      ),
    ).toContain(
      "«عنصر 2-2» (الفئة 2، catA=1, itemA=1) و«عنصر 4-3» (الفئة 4، catB=3, itemB=2) ينتميان للشخص نفسه",
    );

    expect(
      formatRelationDescription(
        { kind: "apart", categoryA: 1, itemA: 0, categoryB: 2, itemB: 3 },
        categories,
      ),
    ).toContain(
      "«عنصر 2-1» (الفئة 2، catA=1, itemA=0) و«عنصر 3-4» (الفئة 3، catB=2, itemB=3) لا ينتميان للشخص نفسه",
    );
  });

  it("formats a complete skeleton guide and batch Markdown document", () => {
    const draft = buildSkeletonDraft({
      id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
      size: 3,
      solution: [
        [1, 2, 0],
        [2, 0, 1],
      ],
      relations: [
        { kind: "is", category: 1, item: 0, primary: 1 },
        { kind: "together", categoryA: 1, itemA: 2, categoryB: 2, itemB: 1 },
        { kind: "isNot", category: 2, item: 0, primary: 0 },
      ],
    });

    const guide = formatSkeletonGuide(draft, "scripts/logic-grid/drafts/example.json");
    const joined = guide.join("\n");
    expect(joined).toContain("3×3 — 0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401");
    expect(joined).toContain("مصفوفة solution: [[1,2,0],[2,0,1]]");
    expect(joined).toContain("1. [is]");
    expect(joined).toContain("2. [together]");
    expect(joined).toContain("3. [isNot]");

    const batch = formatBatchSkeletonGuides([
      { item: draft, filePath: path.join(process.cwd(), "example.json") },
    ]);
    expect(batch).toContain("# دليل تأليف هياكل الألغاز المنطقية");
    expect(batch).toContain("إجمالي الهياكل: 1");
  });
});

describe("readExistingLogicSolutions and generateLogicSkeletons", () => {
  it("loads solutions even from un-authored scaffolds with empty clue texts", async () => {
    const directory = await createTemporaryDirectory();
    const unfilled = buildScaffoldTemplate(3);
    await writeFile(
      path.join(directory, `${unfilled.id}.json`),
      JSON.stringify(unfilled),
      "utf8",
    );

    const fingerprints = await readExistingLogicSolutions([directory]);
    expect(fingerprints.has(logicSolutionFingerprint(3, unfilled.solution))).toBe(true);
  });

  it("rejects malformed JSON in existing drafts directory", async () => {
    const directory = await createTemporaryDirectory();
    await writeFile(path.join(directory, "broken.json"), "{", "utf8");

    await expect(readExistingLogicSolutions([directory])).rejects.toThrow(
      "Invalid existing logic grid JSON",
    );
  });

  it("writes non-duplicate drafts, fails validation until authored, and passes once authored", async () => {
    const directory = await createTemporaryDirectory();
    const guideFilePath = path.join(directory, "guides", "batch.md");

    let sequence = 0;
    const createSequentialId = () => {
      sequence += 1;
      return `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
    };

    const result = await generateLogicSkeletons({
      size: 3,
      count: 3,
      outputDirectory: directory,
      existingDraftsDirectory: directory,
      guideFilePath,
      random: createSeededRandom(99),
      createId: createSequentialId,
    });

    expect(result.filePaths).toHaveLength(3);
    expect(result.items).toHaveLength(3);
    expect(result.guides).toHaveLength(3);
    expect(result.guideFilePath).toBe(guideFilePath);

    const writtenGuide = await readFile(guideFilePath, "utf8");
    expect(writtenGuide).toContain("إجمالي الهياكل: 3");

    const fileNames = (await readdir(directory)).filter((name) =>
      name.endsWith(".json"),
    );
    expect(fileNames).toHaveLength(3);

    // Un-authored skeleton drafts deliberately fail schema validation (empty text).
    for (const item of result.items) {
      expect(logicBankItemSchema.safeParse(item).success).toBe(false);
    }

    // Filling in unique Arabic labels, items, and clue texts produces valid bank items.
    const authored: LogicBankItem[] = result.items.map((item, puzzleIndex) => {
      const categories = item.payload.categories.map((category, categoryIndex) => ({
        label: `فئة-${puzzleIndex}-${categoryIndex}`,
        items: category.items.map(
          (_, itemIndex) => `عنصر-${puzzleIndex}-${categoryIndex}-${itemIndex}`,
        ),
      }));
      return {
        ...item,
        payload: {
          title: `لغز تجريبي ${puzzleIndex + 1}`,
          categories,
          clues: item.payload.clues.map((clue) => {
            const { relation } = clue;
            const text =
              relation.kind === "is" || relation.kind === "isNot"
                ? `${categories[0]!.items[relation.primary]!} مع ${categories[relation.category]!.items[relation.item]!}.`
                : `${categories[relation.categoryA]!.items[relation.itemA]!} مع ${categories[relation.categoryB]!.items[relation.itemB]!}.`;
            return { ...clue, text };
          }),
        },
      };
    });

    const report = createLogicValidationReport(
      authored.map((item, index) => ({
        filePath: result.filePaths[index]!,
        input: item,
      })),
    );
    expect(report.issues).toEqual([]);
    expect(report.items).toHaveLength(3);
  });

  it("writes zero files if generation fails due to solution exhaustion", async () => {
    const existingDirectory = await createTemporaryDirectory();
    const outputDirectory = await createTemporaryDirectory();

    await generateLogicSkeletons({
      size: 3,
      count: 35,
      outputDirectory: existingDirectory,
      existingDraftsDirectory: existingDirectory,
      random: createSeededRandom(5),
    });

    await expect(
      generateLogicSkeletons({
        size: 3,
        count: 2,
        outputDirectory,
        existingDraftsDirectory: existingDirectory,
        random: createSeededRandom(6),
      }),
    ).rejects.toThrow("Only 1 unused 3×3 solution grid(s) remain");

    expect(await readdir(outputDirectory)).toEqual([]);
  });

  it("never duplicates solutions across consecutive runs in the same directory", async () => {
    const directory = await createTemporaryDirectory();

    const first = await generateLogicSkeletons({
      size: 3,
      count: 18,
      outputDirectory: directory,
      existingDraftsDirectory: directory,
      random: createSeededRandom(10),
    });
    const second = await generateLogicSkeletons({
      size: 3,
      count: 18,
      outputDirectory: directory,
      existingDraftsDirectory: directory,
      random: createSeededRandom(20),
    });

    const allSolutions = new Set(
      [...first.items, ...second.items].map((item) =>
        logicSolutionFingerprint(3, item.solution),
      ),
    );
    expect(allSolutions.size).toBe(36);
  });
});

describe("parseSkeletonCliArgs", () => {
  it("parses required and optional flags cleanly", () => {
    expect(parseSkeletonCliArgs(["--help"])).toEqual({ help: true });
    expect(parseSkeletonCliArgs(["--size", "3"])).toEqual({
      help: false,
      size: 3,
      count: 1,
      output: undefined,
      seed: undefined,
      guide: undefined,
    });
    expect(
      parseSkeletonCliArgs([
        "--size",
        "4",
        "--count",
        "12",
        "--seed",
        "42",
        "--output",
        "out-dir",
        "--guide",
        "out-guide.md",
      ]),
    ).toEqual({
      help: false,
      size: 4,
      count: 12,
      seed: 42,
      output: path.resolve("out-dir"),
      guide: path.resolve("out-guide.md"),
    });
  });

  it("rejects missing or invalid flags", () => {
    expect(() => parseSkeletonCliArgs([])).toThrow("--size");
    expect(() => parseSkeletonCliArgs(["--size", "5"])).toThrow("--size");
    expect(() => parseSkeletonCliArgs(["--size", "3", "--count", "0"])).toThrow(
      "--count",
    );
    expect(() => parseSkeletonCliArgs(["--size", "3", "--count", "abc"])).toThrow(
      "--count",
    );
    expect(() => parseSkeletonCliArgs(["--size", "3", "--seed", "1.5"])).toThrow(
      "--seed",
    );
    expect(() => parseSkeletonCliArgs(["--size", "3", "--output", "  "])).toThrow(
      "--output",
    );
    expect(() => parseSkeletonCliArgs(["--size", "3", "--guide", " "])).toThrow(
      "--guide",
    );
  });
});
