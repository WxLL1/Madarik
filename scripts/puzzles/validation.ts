import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import { normalizeArabic } from "../../lib/game/normalize";
import { puzzleSchema, type Puzzle } from "../../lib/game/schemas";

/**
 * Script-level content contract. The PRD fixes the four per-group difficulty
 * levels, and generated days rely on their stable 1–4 order.
 */
export const puzzleContentSchema = puzzleSchema.superRefine((puzzle, context) => {
  puzzle.groups.forEach((group, index) => {
    if (group.difficulty !== index + 1) {
      context.addIssue({
        code: "custom",
        message: "Groups must use difficulties 1, 2, 3, 4 in order",
        path: ["groups", index, "difficulty"],
      });
    }
  });
});

export interface PuzzleFileInput {
  readonly filePath: string;
  readonly input: unknown;
}

export interface ValidationIssue {
  readonly filePath: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidatedPuzzleFile {
  readonly filePath: string;
  readonly puzzle: Puzzle;
}

export interface PuzzleValidationReport {
  readonly fileCount: number;
  readonly puzzles: readonly ValidatedPuzzleFile[];
  readonly issues: readonly ValidationIssue[];
}

export function validatePuzzleContent(input: unknown): Puzzle {
  return puzzleContentSchema.parse(input);
}

export function getNormalizedPuzzleWords(puzzle: Puzzle): string[] {
  return puzzle.groups.flatMap((group) =>
    group.words.map((word) => normalizeArabic(word)),
  );
}

function formatIssuePath(issuePath: readonly PropertyKey[]): string {
  return issuePath.length > 0 ? issuePath.map(String).join(".") : "<root>";
}

/** Validates parsed objects and checks UUID and normalized-word collisions. */
export function createPuzzleValidationReport(
  files: readonly PuzzleFileInput[],
): PuzzleValidationReport {
  const issues: ValidationIssue[] = [];
  const puzzles: ValidatedPuzzleFile[] = [];
  const firstId = new Map<string, string>();
  const firstWord = new Map<string, string>();

  for (const file of files) {
    const parsed = puzzleContentSchema.safeParse(file.input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({
          filePath: file.filePath,
          path: formatIssuePath(issue.path),
          message: issue.message,
        });
      }
      continue;
    }

    const puzzle = parsed.data;
    const idKey = puzzle.id.toLowerCase();
    const previousIdFile = firstId.get(idKey);
    if (previousIdFile) {
      issues.push({
        filePath: file.filePath,
        path: "id",
        message: `Duplicate puzzle UUID; already used by ${previousIdFile}`,
      });
    } else {
      firstId.set(idKey, file.filePath);
    }

    for (const word of getNormalizedPuzzleWords(puzzle)) {
      const previousWordFile = firstWord.get(word);
      if (previousWordFile) {
        issues.push({
          filePath: file.filePath,
          path: "groups",
          message: `Normalized word "${word}" is already used by ${previousWordFile}`,
        });
      } else {
        firstWord.set(word, file.filePath);
      }
    }

    puzzles.push({ filePath: file.filePath, puzzle });
  }

  return { fileCount: files.length, puzzles, issues };
}

async function listJsonFiles(inputPath: string): Promise<string[]> {
  let inputStat;
  try {
    inputStat = await stat(inputPath);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      throw new Error(`Puzzle path does not exist: ${inputPath}`);
    }
    throw error;
  }

  if (inputStat.isFile()) {
    return [inputPath];
  }
  if (!inputStat.isDirectory()) {
    throw new Error(`Puzzle path is not a file or directory: ${inputPath}`);
  }

  return (await readdir(inputPath))
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort()
    .map((fileName) => path.join(inputPath, fileName));
}

/** Reads one JSON puzzle file or all JSON files in a directory. */
export async function validatePuzzlePath(
  inputPath: string,
): Promise<PuzzleValidationReport> {
  const filePaths = await listJsonFiles(inputPath);
  if (filePaths.length === 0) {
    return {
      fileCount: 0,
      puzzles: [],
      issues: [
        {
          filePath: inputPath,
          path: "<root>",
          message: "No JSON puzzle files were found",
        },
      ],
    };
  }

  const loaded = await Promise.all(
    filePaths.map(
      async (
        filePath,
      ): Promise<
        | { readonly kind: "file"; readonly filePath: string; readonly input: unknown }
        | {
            readonly kind: "issue";
            readonly filePath: string;
            readonly message: string;
          }
      > => {
        try {
          const text = await readFile(filePath, "utf8");
          return {
            kind: "file",
            filePath,
            input: JSON.parse(text.replace(/^\uFEFF/, "")) as unknown,
          };
        } catch (error) {
          const message =
            error instanceof SyntaxError
              ? `Invalid JSON: ${error.message}`
              : `Unable to read file: ${error instanceof Error ? error.message : String(error)}`;
          return { kind: "issue", filePath, message };
        }
      },
    ),
  );

  const files: PuzzleFileInput[] = [];
  const readIssues: ValidationIssue[] = [];
  for (const file of loaded) {
    if (file.kind === "issue") {
      readIssues.push({
        filePath: file.filePath,
        path: "<root>",
        message: file.message,
      });
    } else {
      files.push({ filePath: file.filePath, input: file.input });
    }
  }

  const report = createPuzzleValidationReport(files);
  return {
    fileCount: filePaths.length,
    puzzles: report.puzzles,
    issues: [...readIssues, ...report.issues],
  };
}

/** Formats deterministic operator-facing lines for a validation report. */
export function formatValidationReport(
  report: PuzzleValidationReport,
  baseDirectory: string = process.cwd(),
): string[] {
  if (report.issues.length === 0) {
    return [
      `Puzzle validation passed: ${report.puzzles.length} puzzle(s) across ${report.fileCount} file(s).`,
    ];
  }

  const lines = [
    `Puzzle validation failed: ${report.issues.length} issue(s) across ${report.fileCount} file(s).`,
  ];
  for (const issue of report.issues) {
    const displayPath = path.relative(baseDirectory, issue.filePath) || issue.filePath;
    lines.push(`  - ${displayPath} [${issue.path}]: ${issue.message}`);
  }
  return lines;
}
