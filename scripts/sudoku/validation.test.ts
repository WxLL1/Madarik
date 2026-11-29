import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  clueCount,
  hasUniqueSolution,
  type SudokuBankItem,
} from "../../lib/game/sudoku";
import {
  createSudokuValidationReport,
  formatSudokuValidationReport,
  validateSudokuPath,
} from "./validation";

const SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

const GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];

function swapDigits(grid: readonly number[], first: number, second: number): number[] {
  return grid.map((value) =>
    value === first ? second : value === second ? first : value,
  );
}

/** A second, genuinely different puzzle: digits 1 and 2 swapped on the first. */
function createItem(index: number): SudokuBankItem {
  const solution = index % 2 === 0 ? SOLUTION : swapDigits(SOLUTION, 1, 2);
  return {
    id: `0b8dfad6-2f52-4c31-9ac4-1d6f0d9de4${String(index + 1).padStart(2, "0")}`,
    size: 4,
    payload: { givens: index % 2 === 0 ? [...GIVENS] : swapDigits(GIVENS, 1, 2) },
    solution,
  };
}

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/sudoku/.tmp-validation-"),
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

describe("createSudokuValidationReport", () => {
  it("accepts structurally valid, unique, in-window items", () => {
    const report = createSudokuValidationReport([
      { filePath: "a.json", input: createItem(0) },
      { filePath: "b.json", input: createItem(1) },
    ]);

    expect(report.issues).toEqual([]);
    expect(report.items).toHaveLength(2);
    expect(clueCount(report.items[0]!.item.payload.givens)).toBe(8);
    expect(hasUniqueSolution(report.items[1]!.item.payload.givens, 4)).toBe(true);
  });

  it("rejects duplicate UUIDs, solutions, and givens across files", () => {
    const report = createSudokuValidationReport([
      { filePath: "a.json", input: createItem(0) },
      { filePath: "b.json", input: createItem(0) },
      { filePath: "c.json", input: { ...createItem(1), id: createItem(2).id } },
    ]);

    expect(report.issues.map((issue) => issue.path)).toContain("id");
    expect(report.issues.map((issue) => issue.path)).toContain("solution");
    expect(report.issues.map((issue) => issue.path)).toContain("payload.givens");
  });

  it("rejects clue counts outside the size window", () => {
    const full = { ...createItem(0), payload: { givens: [...SOLUTION] } };
    const report = createSudokuValidationReport([
      { filePath: "full.json", input: full },
    ]);

    expect(
      report.issues.some((issue) => issue.message.includes("outside the 4×4 window")),
    ).toBe(true);
  });

  it("rejects givens without a solver-proven unique solution", () => {
    const ambiguous = { ...createItem(0) };
    ambiguous.payload = {
      givens: [1, 0, 0, 0, 0, 4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1],
    };

    const report = createSudokuValidationReport([
      { filePath: "ambiguous.json", input: ambiguous },
    ]);

    expect(
      report.issues.some((issue) => issue.message.includes("unique solution")),
    ).toBe(true);
  });

  it("reports schema violations with file and issue path", () => {
    const broken = createItem(0);
    broken.payload.givens[0] = 9;
    const report = createSudokuValidationReport([
      { filePath: "broken.json", input: broken },
    ]);

    expect(report.items).toHaveLength(0);
    expect(report.issues[0]?.filePath).toBe("broken.json");
    expect(report.issues[0]?.path).toBe("payload.givens");
  });
});

describe("validateSudokuPath", () => {
  it("reads every JSON file in a directory and reports problems together", async () => {
    const directory = await createTemporaryDirectory();
    await writeItem(directory, "a.json", createItem(0));
    await writeItem(directory, "b.json", createItem(1));
    await writeFile(path.join(directory, "broken.json"), "{", "utf8");
    await writeItem(directory, "c.txt", "not json");

    const report = await validateSudokuPath(directory);

    expect(report.fileCount).toBe(3);
    expect(report.items).toHaveLength(2);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.filePath).toContain("broken.json");
    expect(report.issues[0]?.message).toContain("Invalid JSON");
  });

  it("reports an empty directory as a single issue", async () => {
    const directory = await createTemporaryDirectory();
    const report = await validateSudokuPath(directory);

    expect(report.fileCount).toBe(0);
    expect(report.issues[0]?.message).toContain("No JSON sudoku files");
  });

  it("throws for a missing path", async () => {
    await expect(validateSudokuPath("missing/path")).rejects.toThrow(
      "Sudoku path does not exist",
    );
  });
});

describe("formatSudokuValidationReport", () => {
  it("summarizes success and lists failures deterministically", () => {
    const passed = createSudokuValidationReport([
      { filePath: "a.json", input: createItem(0) },
    ]);
    expect(formatSudokuValidationReport(passed)).toEqual([
      "Sudoku validation passed: 1 puzzle(s) across 1 file(s).",
    ]);

    const failed = createSudokuValidationReport([{ filePath: "a.json", input: null }]);
    const lines = formatSudokuValidationReport(failed);
    expect(lines[0]).toContain("Sudoku validation failed");
    expect(lines[1]).toContain("a.json");
  });
});
