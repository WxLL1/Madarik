import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  buildPuzzleScaffoldTemplate,
  parseScaffoldCliArgs,
  scaffoldPuzzleDraft,
} from "./scaffold";
import { validatePuzzlePath } from "./validation";

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/puzzles/.tmp-scaffold-"),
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

describe("parseScaffoldCliArgs", () => {
  it("parses default and --output arguments", () => {
    expect(parseScaffoldCliArgs([])).toEqual({ help: false, output: undefined });
    expect(parseScaffoldCliArgs(["--output", "custom-dir"])).toEqual({
      help: false,
      output: path.resolve("custom-dir"),
    });
    expect(parseScaffoldCliArgs(["--help"])).toEqual({ help: true });
    expect(() => parseScaffoldCliArgs(["--output", "   "])).toThrow();
  });
});

describe("scaffoldPuzzleDraft", () => {
  it("creates a blank template that intentionally fails validation until authored", async () => {
    const directory = await createTemporaryDirectory();
    const template = buildPuzzleScaffoldTemplate();

    expect(template.type).toBe("word_connections");
    expect(template.groups.map((group) => group.difficulty)).toEqual([1, 2, 3, 4]);

    const filePath = await scaffoldPuzzleDraft({ outputDirectory: directory });
    const written = JSON.parse(await readFile(filePath, "utf8"));
    expect(written.type).toBe("word_connections");

    const report = await validatePuzzlePath(directory);
    expect(report.issues.length).toBeGreaterThan(0);
  });
});
