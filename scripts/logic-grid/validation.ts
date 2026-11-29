import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  hasUniqueSolution,
  logicBankItemSchema,
  type LogicBankItem,
} from "../../lib/game/logic-grid";

export interface LogicFileInput {
  readonly filePath: string;
  readonly input: unknown;
}

export interface ValidationIssue {
  readonly filePath: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidatedLogicFile {
  readonly filePath: string;
  readonly item: LogicBankItem;
}

export interface LogicValidationReport {
  readonly fileCount: number;
  readonly items: readonly ValidatedLogicFile[];
  readonly issues: readonly ValidationIssue[];
}

function formatIssuePath(issuePath: readonly PropertyKey[]): string {
  return issuePath.length > 0 ? issuePath.map(String).join(".") : "<root>";
}

function solutionFingerprint(item: LogicBankItem): string {
  return JSON.stringify([item.size, item.solution]);
}

function payloadFingerprint(item: LogicBankItem): string {
  return JSON.stringify([item.size, item.payload]);
}

/**
 * Validates parsed draft items with the Zod contract (which already proves
 * every clue holds on the stored solution), then applies the bank rules a
 * schema cannot express: the exhaustive uniqueness proof (PRD §6: solution
 * unique) and duplicate UUIDs, solutions, or payloads across files.
 */
export function createLogicValidationReport(
  files: readonly LogicFileInput[],
): LogicValidationReport {
  const issues: ValidationIssue[] = [];
  const items: ValidatedLogicFile[] = [];
  const firstId = new Map<string, string>();
  const firstSolution = new Map<string, string>();
  const firstPayload = new Map<string, string>();

  for (const file of files) {
    const parsed = logicBankItemSchema.safeParse(file.input);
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

    const payloadKey = payloadFingerprint(item);
    const previousPayloadFile = firstPayload.get(payloadKey);
    if (previousPayloadFile) {
      issues.push({
        filePath: file.filePath,
        path: "payload",
        message: `Duplicate puzzle content; already used by ${previousPayloadFile}`,
      });
    } else {
      firstPayload.set(payloadKey, file.filePath);
    }

    if (!hasUniqueSolution({ size: item.size, clues: item.payload.clues })) {
      issues.push({
        filePath: file.filePath,
        path: "payload.clues",
        message: "Clues do not determine a unique solution (enumerated count ≠ 1)",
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
      throw new Error(`Logic grid path does not exist: ${inputPath}`);
    }
    throw error;
  }

  if (inputStat.isFile()) {
    return [inputPath];
  }
  if (!inputStat.isDirectory()) {
    throw new Error(`Logic grid path is not a file or directory: ${inputPath}`);
  }

  return (await readdir(inputPath))
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort()
    .map((fileName) => path.join(inputPath, fileName));
}

/** Reads one JSON draft file or all JSON files in a directory. */
export async function validateLogicPath(
  inputPath: string,
): Promise<LogicValidationReport> {
  const filePaths = await listJsonFiles(inputPath);
  if (filePaths.length === 0) {
    return {
      fileCount: 0,
      items: [],
      issues: [
        {
          filePath: inputPath,
          path: "<root>",
          message: "No JSON logic grid files were found",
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

  const files: LogicFileInput[] = [];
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

  const report = createLogicValidationReport(files);
  return {
    fileCount: filePaths.length,
    items: report.items,
    issues: [...readIssues, ...report.issues],
  };
}

/** Formats deterministic operator-facing lines for a validation report. */
export function formatLogicValidationReport(
  report: LogicValidationReport,
  baseDirectory: string = process.cwd(),
): string[] {
  if (report.issues.length === 0) {
    return [
      `Logic grid validation passed: ${report.items.length} puzzle(s) across ${report.fileCount} file(s).`,
    ];
  }

  const lines = [
    `Logic grid validation failed: ${report.issues.length} issue(s) across ${report.fileCount} file(s).`,
  ];
  for (const issue of report.issues) {
    const displayPath = path.relative(baseDirectory, issue.filePath) || issue.filePath;
    lines.push(`  - ${displayPath} [${issue.path}]: ${issue.message}`);
  }
  return lines;
}
