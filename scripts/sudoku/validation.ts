import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  clueCount,
  hasUniqueSolution,
  sudokuBankItemSchema,
  sudokuClueCountRange,
  type SudokuBankItem,
} from "../../lib/game/sudoku";

export interface SudokuFileInput {
  readonly filePath: string;
  readonly input: unknown;
}

export interface ValidationIssue {
  readonly filePath: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidatedSudokuFile {
  readonly filePath: string;
  readonly item: SudokuBankItem;
}

export interface SudokuValidationReport {
  readonly fileCount: number;
  readonly items: readonly ValidatedSudokuFile[];
  readonly issues: readonly ValidationIssue[];
}

function formatIssuePath(issuePath: readonly PropertyKey[]): string {
  return issuePath.length > 0 ? issuePath.map(String).join(".") : "<root>";
}

function solutionFingerprint(item: SudokuBankItem): string {
  return JSON.stringify([item.size, item.solution]);
}

function givensFingerprint(item: SudokuBankItem): string {
  return JSON.stringify([item.size, item.payload.givens]);
}

/**
 * Validates parsed draft items with the Zod contract, then applies the bank
 * rules a schema cannot express: the clue-count window of the size, the
 * solver-verified unique solution (PRD §6: solver count = 1), and duplicate
 * UUIDs, solutions, or givens across files.
 */
export function createSudokuValidationReport(
  files: readonly SudokuFileInput[],
): SudokuValidationReport {
  const issues: ValidationIssue[] = [];
  const items: ValidatedSudokuFile[] = [];
  const firstId = new Map<string, string>();
  const firstSolution = new Map<string, string>();
  const firstGivens = new Map<string, string>();

  for (const file of files) {
    const parsed = sudokuBankItemSchema.safeParse(file.input);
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

    const item = parsed.data;

    const idKey = item.id.toLowerCase();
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

    const solutionKey = solutionFingerprint(item);
    const previousSolutionFile = firstSolution.get(solutionKey);
    if (previousSolutionFile) {
      issues.push({
        filePath: file.filePath,
        path: "solution",
        message: `Duplicate solution grid; already used by ${previousSolutionFile}`,
      });
    } else {
      firstSolution.set(solutionKey, file.filePath);
    }

    const givensKey = givensFingerprint(item);
    const previousGivensFile = firstGivens.get(givensKey);
    if (previousGivensFile) {
      issues.push({
        filePath: file.filePath,
        path: "payload.givens",
        message: `Duplicate givens grid; already used by ${previousGivensFile}`,
      });
    } else {
      firstGivens.set(givensKey, file.filePath);
    }

    const range = sudokuClueCountRange(item.size);
    const clues = clueCount(item.payload.givens);
    if (clues < range.min || clues > range.max) {
      issues.push({
        filePath: file.filePath,
        path: "payload.givens",
        message: `Clue count ${clues} is outside the ${item.size}×${item.size} window ${range.min}–${range.max}`,
      });
    }

    if (!hasUniqueSolution(item.payload.givens, item.size)) {
      issues.push({
        filePath: file.filePath,
        path: "payload.givens",
        message: "Givens do not prove a unique solution (solver count ≠ 1)",
      });
    }

    items.push({ filePath: file.filePath, item });
  }

  return { fileCount: files.length, items, issues };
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
      throw new Error(`Sudoku path does not exist: ${inputPath}`);
    }
    throw error;
  }

  if (inputStat.isFile()) {
    return [inputPath];
  }
  if (!inputStat.isDirectory()) {
    throw new Error(`Sudoku path is not a file or directory: ${inputPath}`);
  }

  return (await readdir(inputPath))
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort()
    .map((fileName) => path.join(inputPath, fileName));
}

/** Reads one JSON draft file or all JSON files in a directory. */
export async function validateSudokuPath(
  inputPath: string,
): Promise<SudokuValidationReport> {
  const filePaths = await listJsonFiles(inputPath);
  if (filePaths.length === 0) {
    return {
      fileCount: 0,
      items: [],
      issues: [
        {
          filePath: inputPath,
          path: "<root>",
          message: "No JSON sudoku files were found",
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

  const files: SudokuFileInput[] = [];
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

  const report = createSudokuValidationReport(files);
  return {
    fileCount: filePaths.length,
    items: report.items,
    issues: [...readIssues, ...report.issues],
  };
}

/** Formats deterministic operator-facing lines for a validation report. */
export function formatSudokuValidationReport(
  report: SudokuValidationReport,
  baseDirectory: string = process.cwd(),
): string[] {
  if (report.issues.length === 0) {
    return [
      `Sudoku validation passed: ${report.items.length} puzzle(s) across ${report.fileCount} file(s).`,
    ];
  }

  const lines = [
    `Sudoku validation failed: ${report.issues.length} issue(s) across ${report.fileCount} file(s).`,
  ];
  for (const issue of report.issues) {
    const displayPath = path.relative(baseDirectory, issue.filePath) || issue.filePath;
    lines.push(`  - ${displayPath} [${issue.path}]: ${issue.message}`);
  }
  return lines;
}
