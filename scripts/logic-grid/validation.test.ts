import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  hasUniqueSolution,
  type LogicBankItem,
  type LogicContent,
  type LogicRelation,
} from "../../lib/game/logic-grid";
import {
  createLogicValidationReport,
  formatLogicValidationReport,
  validateLogicPath,
} from "./validation";

function createMixedContent(): LogicContent {
  return {
    size: 3,
    payload: {
      title: "لغز الأشخاص والمدن",
      categories: [
        { label: "الأشخاص", items: ["سارة", "ليلى", "نورة"] },
        { label: "المدن", items: ["جدة", "الرياض", "الدمام"] },
        { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة"] },
      ],
      clues: [
        {
          text: "سارة تسكن في جدة.",
          relation: { kind: "is", category: 1, item: 0, primary: 0 },
        },
        {
          text: "ليلى ليست في الدمام.",
          relation: { kind: "isNot", category: 1, item: 1, primary: 2 },
        },
        {
          text: "هواية سارة هي القراءة.",
          relation: { kind: "is", category: 2, item: 0, primary: 0 },
        },
        {
          text: "صاحبة الرياض هي صاحبة الرسم.",
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 1,
            categoryB: 2,
            itemB: 1,
          },
        },
        {
          text: "صاحبة الدمام ليست صاحبة الرسم.",
          relation: { kind: "apart", categoryA: 1, itemA: 2, categoryB: 2, itemB: 1 },
        },
      ],
    },
    solution: [
      [0, 1, 2],
      [0, 1, 2],
    ],
  };
}

function createSize4Content(): LogicContent {
  const clues: { text: string; relation: LogicRelation }[] = [1, 2, 3].flatMap(
    (category) =>
      [0, 1, 2].map((item) => ({
        text: `ربط مباشر ${category}-${item}.`,
        relation: { kind: "is", category, item, primary: item + 1 },
      })),
  );
  return {
    size: 4,
    payload: {
      title: "لغز رباعي",
      categories: [
        { label: "الأشخاص", items: ["أحمد", "خالد", "عمر", "سعد"] },
        { label: "المدن", items: ["جدة", "الرياض", "الدمام", "مكة"] },
        { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة", "المشي"] },
        { label: "الحيوانات", items: ["قطة", "كلب", "أرنب", "عصفور"] },
      ],
      clues,
    },
    solution: [
      [1, 2, 3, 0],
      [1, 2, 3, 0],
      [1, 2, 3, 0],
    ],
  };
}

function createItem(content: LogicContent, id: string): LogicBankItem {
  return { id, ...content };
}

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/logic-grid/.tmp-validation-"),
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

describe("createLogicValidationReport", () => {
  it("accepts structurally valid, unique-solution items", () => {
    const report = createLogicValidationReport([
      {
        filePath: "a.json",
        input: createItem(createMixedContent(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
      },
      {
        filePath: "b.json",
        input: createItem(createSize4Content(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de402"),
      },
    ]);

    expect(report.issues).toEqual([]);
    expect(report.items).toHaveLength(2);
    expect(
      hasUniqueSolution({
        size: report.items[0]!.item.size,
        clues: report.items[0]!.item.payload.clues,
      }),
    ).toBe(true);
    expect(
      hasUniqueSolution({
        size: report.items[1]!.item.size,
        clues: report.items[1]!.item.payload.clues,
      }),
    ).toBe(true);
  });

  it("rejects duplicate UUIDs, solutions, and payloads across files", () => {
    const first = createItem(
      createMixedContent(),
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );
    const sameId = { ...first, id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401" };
    const sameSolutionDifferentPayload = {
      ...createItem(createMixedContent(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de403"),
      payload: { ...first.payload, title: "عنوان آخر" },
    };
    const samePayload = {
      ...first,
      id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de404",
      solution: [
        [1, 0, 2],
        [0, 1, 2],
      ],
    };

    const report = createLogicValidationReport([
      { filePath: "a.json", input: first },
      { filePath: "b.json", input: sameId },
      { filePath: "c.json", input: sameSolutionDifferentPayload },
      { filePath: "d.json", input: samePayload },
    ]);

    const paths = report.issues.map((issue) => issue.path);
    expect(paths).toContain("id");
    expect(paths).toContain("solution");
    expect(paths).toContain("payload");
  });

  it("rejects clue sets without an enumerated unique solution", () => {
    const ambiguous = createItem(
      createMixedContent(),
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );
    // Three in-window clues whose remaining assignment space still holds two
    // models: row 1 is forced, row 2 stays free beyond its first item.
    ambiguous.payload.clues = [
      {
        text: "سارة تسكن في جدة.",
        relation: { kind: "is", category: 1, item: 0, primary: 0 },
      },
      {
        text: "ليلى ليست في الدمام.",
        relation: { kind: "isNot", category: 1, item: 1, primary: 2 },
      },
      {
        text: "هواية سارة هي القراءة.",
        relation: { kind: "is", category: 2, item: 0, primary: 0 },
      },
    ];

    const report = createLogicValidationReport([
      { filePath: "ambiguous.json", input: ambiguous },
    ]);

    expect(
      report.issues.some((issue) => issue.message.includes("unique solution")),
    ).toBe(true);
  });

  it("reports schema violations with file and issue path", () => {
    const broken = createItem(
      createMixedContent(),
      "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
    );
    broken.payload.categories[0]!.items[0] = "ليلى";
    const report = createLogicValidationReport([
      { filePath: "broken.json", input: broken },
    ]);

    expect(report.items).toHaveLength(0);
    expect(report.issues[0]?.filePath).toBe("broken.json");
    expect(report.issues[0]?.message).toContain("unique across the grid");
  });
});

describe("validateLogicPath", () => {
  it("reads every JSON file in a directory and reports problems together", async () => {
    const directory = await createTemporaryDirectory();
    await writeItem(
      directory,
      "a.json",
      createItem(createMixedContent(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
    );
    await writeItem(
      directory,
      "b.json",
      createItem(createSize4Content(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de402"),
    );
    await writeFile(path.join(directory, "broken.json"), "{", "utf8");
    await writeItem(directory, "c.txt", "not json");

    const report = await validateLogicPath(directory);

    expect(report.fileCount).toBe(3);
    expect(report.items).toHaveLength(2);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.filePath).toContain("broken.json");
    expect(report.issues[0]?.message).toContain("Invalid JSON");
  });

  it("reports an empty directory as a single issue", async () => {
    const directory = await createTemporaryDirectory();
    const report = await validateLogicPath(directory);

    expect(report.fileCount).toBe(0);
    expect(report.issues[0]?.message).toContain("No JSON logic grid files");
  });

  it("throws for a missing path", async () => {
    await expect(validateLogicPath("missing/path")).rejects.toThrow(
      "Logic grid path does not exist",
    );
  });
});

describe("formatLogicValidationReport", () => {
  it("summarizes success and lists failures deterministically", () => {
    const passed = createLogicValidationReport([
      {
        filePath: "a.json",
        input: createItem(createMixedContent(), "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401"),
      },
    ]);
    expect(formatLogicValidationReport(passed)).toEqual([
      "Logic grid validation passed: 1 puzzle(s) across 1 file(s).",
    ]);

    const failed = createLogicValidationReport([{ filePath: "a.json", input: null }]);
    const lines = formatLogicValidationReport(failed);
    expect(lines[0]).toContain("Logic grid validation failed");
    expect(lines[1]).toContain("a.json");
  });
});
