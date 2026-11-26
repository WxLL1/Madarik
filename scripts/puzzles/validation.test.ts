import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import { runValidationCli } from "./validate-cli";
import {
  createPuzzleValidationReport,
  formatValidationReport,
  validatePuzzlePath,
} from "./validation";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/puzzles/.tmp-validation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

function createPuzzle(index: number): Puzzle {
  return {
    id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `مفردة${index}_${difficulty}_${word}`),
    })),
  };
}

async function writePuzzle(
  directory: string,
  fileName: string,
  input: unknown,
): Promise<string> {
  const filePath = path.join(directory, fileName);
  await writeFile(filePath, JSON.stringify(input), "utf8");
  return filePath;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("validatePuzzlePath", () => {
  it("accepts valid files with globally unique IDs and normalized words", async () => {
    const directory = await createTemporaryDirectory();
    await writePuzzle(directory, "a.json", createPuzzle(0));
    await writePuzzle(directory, "b.json", createPuzzle(1));

    const report = await validatePuzzlePath(directory);

    expect(report.fileCount).toBe(2);
    expect(report.puzzles).toHaveLength(2);
    expect(report.issues).toEqual([]);
    expect(formatValidationReport(report)).toEqual([
      "Puzzle validation passed: 2 puzzle(s) across 2 file(s).",
    ]);
  });

  it("reports wrong group counts and invalid JSON without stopping other files", async () => {
    const directory = await createTemporaryDirectory();
    const wrongCount = createPuzzle(0);
    wrongCount.groups.pop();
    await writePuzzle(directory, "wrong-count.json", wrongCount);
    await writeFile(path.join(directory, "broken.json"), "{", "utf8");
    await writePuzzle(directory, "valid.json", createPuzzle(1));

    const report = await validatePuzzlePath(directory);

    expect(report.fileCount).toBe(3);
    expect(report.puzzles).toHaveLength(1);
    expect(report.issues).toHaveLength(2);
    expect(report.issues[0]?.filePath).toContain("broken.json");
    expect(report.issues[1]?.filePath).toContain("wrong-count.json");
    expect(report.issues[1]?.path).toBe("groups");
  });

  it("rejects normalized duplicates inside a puzzle", async () => {
    const directory = await createTemporaryDirectory();
    const puzzle = createPuzzle(0);
    puzzle.groups[0]!.words[0] = "أسد";
    puzzle.groups[0]!.words[1] = "اسد";
    await writePuzzle(directory, "duplicate.json", puzzle);

    const report = await validatePuzzlePath(directory);

    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.path).toBe("groups.0.words.1");
    expect(report.issues[0]?.message).toContain("normalization");
  });

  it("rejects normalized collisions and duplicate UUIDs across files", async () => {
    const directory = await createTemporaryDirectory();
    const first = createPuzzle(0);
    const second = createPuzzle(1);
    first.groups[0]!.words[0] = "شمعة";
    second.groups[0]!.words[0] = "شمعه";
    second.id = first.id;
    await writePuzzle(directory, "a.json", first);
    await writePuzzle(directory, "b.json", second);

    const report = await validatePuzzlePath(directory);

    expect(report.issues).toHaveLength(2);
    expect(report.issues.map((issue) => issue.path)).toEqual(["id", "groups"]);
    expect(report.issues[1]?.message).toContain("شمعه");
  });

  it("requires groups in difficulty order", async () => {
    const directory = await createTemporaryDirectory();
    const puzzle = createPuzzle(0);
    [puzzle.groups[0]!.difficulty, puzzle.groups[1]!.difficulty] = [
      puzzle.groups[1]!.difficulty,
      puzzle.groups[0]!.difficulty,
    ];
    await writePuzzle(directory, "order.json", puzzle);

    const report = await validatePuzzlePath(directory);

    expect(report.issues[0]?.path).toBe("groups.0.difficulty");
    expect(report.issues[0]?.message).toContain("1, 2, 3, 4 in order");
  });
});

describe("validation report and CLI exit code", () => {
  it("returns a non-zero exit code and readable issue lines on failure", async () => {
    const directory = await createTemporaryDirectory();
    const invalid = createPuzzle(0);
    invalid.groups.splice(2);
    await writePuzzle(directory, "invalid.json", invalid);
    const log = vi.fn();
    const error = vi.fn();

    const exitCode = await runValidationCli(["--path", directory], { log, error });

    expect(exitCode).toBe(1);
    expect(log).not.toHaveBeenCalled();
    expect(error.mock.calls[0]?.[0]).toContain("Puzzle validation failed");
    expect(error.mock.calls[1]?.[0]).toContain("invalid.json");

    const report = createPuzzleValidationReport([
      { filePath: "one.json", input: invalid },
    ]);
    expect(formatValidationReport(report)[0]).toContain("failed");
  });

  it("returns zero for a valid directory", async () => {
    const directory = await createTemporaryDirectory();
    await writePuzzle(directory, "valid.json", createPuzzle(0));
    const log = vi.fn();
    const error = vi.fn();

    await expect(runValidationCli(["--path", directory], { log, error })).resolves.toBe(
      0,
    );
    expect(error).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      "Puzzle validation passed: 1 puzzle(s) across 1 file(s).",
    );
  });
});
