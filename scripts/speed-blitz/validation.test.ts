import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { BlitzBankItem, BlitzQuestionContent } from "../../lib/game/speed-blitz";
import {
  createBlitzValidationReport,
  formatBlitzValidationReport,
  validateBlitzPath,
} from "./validation";
import { generateBlitzQuestions } from "./generation";
import type { RandomSource } from "../../lib/game/shuffle";

const ARITHMETIC: BlitzQuestionContent = {
  type: "arithmetic",
  tier: 1,
  payload: {
    kind: "arithmetic",
    prompt: "احسب: 7 + 5",
    options: ["12", "11", "13", "2"],
    a: 7,
    b: 5,
    op: "+",
  },
  answer: "12",
};

function createItem(content: BlitzQuestionContent, id: string): BlitzBankItem {
  return { id, ...content };
}

function createSeededRandom(seed: number): RandomSource {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/speed-blitz/.tmp-validation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

async function writeItem(
  directory: string,
  fileName: string,
  input: unknown,
): Promise<void> {
  await writeFile(path.join(directory, fileName), JSON.stringify(input), "utf8");
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("createBlitzValidationReport", () => {
  it("accepts generated items and freshly hand-written ones", () => {
    const generated = generateBlitzQuestions(
      {
        perTier: 4,
        tiers: [1, 2, 3],
        types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
      },
      createSeededRandom(2026),
    );

    const report = createBlitzValidationReport([
      ...generated.map((item) => ({ filePath: `${item.id}.json`, input: item })),
      {
        filePath: "hand.json",
        input: createItem(ARITHMETIC, "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
      },
    ]);

    expect(report.issues).toEqual([]);
    expect(report.items).toHaveLength(generated.length + 1);
  });

  it("rejects an answer that disagrees with the independent recomputation", () => {
    const tampered = createItem(
      { ...ARITHMETIC, answer: "13" },
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );

    const report = createBlitzValidationReport([
      { filePath: "a.json", input: tampered },
    ]);

    expect(report.issues[0]?.path).toBe("answer");
    expect(report.issues[0]?.message).toContain('"12"');
  });

  it("rejects metadata that determines no well-formed answer at all", () => {
    const negative = createItem(
      {
        ...ARITHMETIC,
        payload: {
          ...ARITHMETIC.payload,
          kind: "arithmetic",
          a: 4,
          b: 9,
          op: "−",
          options: ["0", "5", "13", "1"],
        },
        answer: "5",
      },
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );

    const report = createBlitzValidationReport([
      { filePath: "a.json", input: negative },
    ]);

    expect(report.issues[0]?.path).toBe("answer");
    expect(report.issues[0]?.message).toContain("does not determine");
  });

  it("rejects a tier label that contradicts the difficulty metadata", () => {
    const mistiered = createItem(
      { ...ARITHMETIC, tier: 3 },
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );

    const report = createBlitzValidationReport([
      { filePath: "a.json", input: mistiered },
    ]);

    expect(report.issues[0]?.path).toBe("tier");
    expect(report.issues[0]?.message).toContain("tier label");
  });

  it("rejects duplicate UUIDs and duplicate content across files", () => {
    const first = createItem(ARITHMETIC, "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401");
    const sameId = {
      ...first,
      answer: "11",
      payload: { ...first.payload, options: ["12", "11", "13", "2"] },
    };
    const sameContent = createItem(ARITHMETIC, "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de402");

    const report = createBlitzValidationReport([
      { filePath: "a.json", input: first },
      { filePath: "b.json", input: sameId },
      { filePath: "c.json", input: sameContent },
    ]);

    const paths = report.issues.map((issue) => issue.path);
    expect(paths).toContain("id");
    expect(paths).toContain("payload");
  });

  it("reports schema violations with the file and issue path", () => {
    const broken = createItem(
      {
        ...ARITHMETIC,
        payload: { ...ARITHMETIC.payload, options: ["12", "12", "13", "2"] },
      },
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );

    const report = createBlitzValidationReport([
      { filePath: "broken.json", input: broken },
    ]);

    expect(report.items).toHaveLength(0);
    expect(report.issues[0]?.filePath).toBe("broken.json");
    expect(report.issues[0]?.message).toContain("distinct");
  });
});

describe("validateBlitzPath", () => {
  it("reads every JSON file in a directory and reports problems together", async () => {
    const directory = await createTemporaryDirectory();
    await writeItem(
      directory,
      "a.json",
      createItem(ARITHMETIC, "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
    );
    await writeFile(path.join(directory, "broken.json"), "{", "utf8");
    await writeItem(directory, "c.txt", "not json");

    const report = await validateBlitzPath(directory);

    expect(report.fileCount).toBe(2);
    expect(report.items).toHaveLength(1);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.filePath).toContain("broken.json");
    expect(report.issues[0]?.message).toContain("Invalid JSON");
  });

  it("reports an empty directory as a single issue", async () => {
    const directory = await createTemporaryDirectory();
    const report = await validateBlitzPath(directory);

    expect(report.fileCount).toBe(0);
    expect(report.issues[0]?.message).toContain("No JSON speed blitz files");
  });

  it("throws for a missing path", async () => {
    await expect(validateBlitzPath("missing/path")).rejects.toThrow(
      "Speed blitz path does not exist",
    );
  });
});

describe("formatBlitzValidationReport", () => {
  it("summarizes success and lists failures deterministically", () => {
    const passed = createBlitzValidationReport([
      {
        filePath: "a.json",
        input: createItem(ARITHMETIC, "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
      },
    ]);
    expect(formatBlitzValidationReport(passed)).toEqual([
      "Speed blitz validation passed: 1 question(s) across 1 file(s).",
    ]);

    const failed = createBlitzValidationReport([{ filePath: "a.json", input: null }]);
    const lines = formatBlitzValidationReport(failed);
    expect(lines[0]).toContain("Speed blitz validation failed");
    expect(lines[1]).toContain("a.json");
  });
});
