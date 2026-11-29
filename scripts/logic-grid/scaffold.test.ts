import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { logicBankItemSchema } from "../../lib/game/logic-grid";
import {
  buildScaffoldTemplate,
  parseScaffoldCliArgs,
  scaffoldLogicDraft,
} from "./scaffold";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/logic-grid/.tmp-scaffold-"),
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

describe("buildScaffoldTemplate", () => {
  it("scaffolds the full grid skeleton for both sizes", () => {
    for (const size of [3, 4] as const) {
      const template = buildScaffoldTemplate(size);
      expect(template.size).toBe(size);
      expect(template.payload.categories).toHaveLength(size);
      for (const category of template.payload.categories) {
        expect(category.items).toHaveLength(size);
      }
      expect(template.payload.clues).toHaveLength(size);
      expect(template.solution).toHaveLength(size - 1);
    }
  });

  it("deliberately fails validation while the clue texts are empty", () => {
    const template = buildScaffoldTemplate(3, "لغزي");
    expect(logicBankItemSchema.safeParse(template).success).toBe(false);
    expect(template.payload.title).toBe("لغزي");
  });

  it("becomes valid once every field is authored", () => {
    const template = buildScaffoldTemplate(3, "لغز الأشخاص والمدن");
    template.payload.categories = [
      { label: "الأشخاص", items: ["سارة", "ليلى", "نورة"] },
      { label: "المدن", items: ["جدة", "الرياض", "الدمام"] },
      { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة"] },
    ];
    template.payload.clues = [
      {
        text: "سارة تسكن في جدة.",
        relation: { kind: "is", category: 1, item: 0, primary: 0 },
      },
      {
        text: "ليلى تسكن في الرياض.",
        relation: { kind: "is", category: 1, item: 1, primary: 1 },
      },
      {
        text: "هواية سارة هي القراءة.",
        relation: { kind: "is", category: 2, item: 0, primary: 0 },
      },
    ];
    template.solution = [
      [0, 1, 2],
      [0, 1, 2],
    ];

    expect(logicBankItemSchema.safeParse(template).success).toBe(true);
  });
});

describe("scaffoldLogicDraft", () => {
  it("writes one UUID-named template without overwriting files", async () => {
    const directory = await createTemporaryDirectory();
    const first = await scaffoldLogicDraft({ size: 3, outputDirectory: directory });
    const second = await scaffoldLogicDraft({
      size: 4,
      title: "لغز رباعي",
      outputDirectory: directory,
    });

    const fileNames = (await readdir(directory)).sort();
    expect(fileNames).toHaveLength(2);

    const parsed = logicBankItemSchema.safeParse(
      JSON.parse(await readFile(first, "utf8")),
    );
    expect(parsed.success).toBe(false);

    const secondContent: unknown = JSON.parse(await readFile(second, "utf8"));
    expect(secondContent).toMatchObject({ size: 4, payload: { title: "لغز رباعي" } });
    expect(path.dirname(first)).toBe(directory);
  });
});

describe("parseScaffoldCliArgs", () => {
  it("parses size, optional title, and output", () => {
    expect(parseScaffoldCliArgs(["--size", "4"])).toEqual({
      help: false,
      size: 4,
      title: undefined,
      output: undefined,
    });
    expect(
      parseScaffoldCliArgs(["--size", "3", "--title", "لغز", "--output", "out"]),
    ).toEqual({
      help: false,
      size: 3,
      title: "لغز",
      output: path.resolve("out"),
    });
    expect(parseScaffoldCliArgs(["--help"])).toEqual({ help: true });
  });

  it("rejects missing or invalid options", () => {
    expect(() => parseScaffoldCliArgs([])).toThrow("--size");
    expect(() => parseScaffoldCliArgs(["--size", "5"])).toThrow("--size");
    expect(() => parseScaffoldCliArgs(["--size", "3", "--title", " "])).toThrow(
      "--title",
    );
  });
});
