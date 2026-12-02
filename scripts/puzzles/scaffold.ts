import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import type { Difficulty, Puzzle } from "../../lib/game/schemas";
import { DEFAULT_DRAFT_DIRECTORY } from "./generation";

const DIFFICULTY_LEVELS: readonly Difficulty[] = [1, 2, 3, 4];

/**
 * Builds a blank draft the author fills by hand. Placeholder labels and words
 * are empty on purpose so the file fails validation (and can never be
 * imported) until real Arabic content is authored.
 */
export function buildPuzzleScaffoldTemplate(): Puzzle {
  return {
    id: randomUUID(),
    type: "word_connections",
    groups: DIFFICULTY_LEVELS.map((difficulty) => ({
      label: "",
      difficulty,
      words: ["", "", "", ""],
    })),
  };
}

export type ScaffoldCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly output?: string;
    };

export function parseScaffoldCliArgs(args: readonly string[]): ScaffoldCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    output: output === undefined ? undefined : path.resolve(output),
  };
}

/** Writes one blank puzzle scaffold draft; existing files are never overwritten. */
export async function scaffoldPuzzleDraft(
  options: {
    readonly outputDirectory?: string;
  } = {},
): Promise<string> {
  const outputDirectory = options.outputDirectory ?? DEFAULT_DRAFT_DIRECTORY;
  const template = buildPuzzleScaffoldTemplate();
  await mkdir(outputDirectory, { recursive: true });
  const filePath = path.join(outputDirectory, `${template.id}.json`);
  await writeFile(filePath, `${JSON.stringify(template, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  });
  return filePath;
}
