import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  blitzBankItemSchema,
  blitzTierMatchesDifficulty,
  recomputeAnswer,
  type BlitzBankItem,
} from "../../lib/game/speed-blitz";

export interface BlitzFileInput {
  readonly filePath: string;
  readonly input: unknown;
}

export interface ValidationIssue {
  readonly filePath: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidatedBlitzFile {
  readonly filePath: string;
  readonly item: BlitzBankItem;
}

export interface BlitzValidationReport {
  readonly fileCount: number;
  readonly items: readonly ValidatedBlitzFile[];
  readonly issues: readonly ValidationIssue[];
}

function formatIssuePath(issuePath: readonly PropertyKey[]): string {
  return issuePath.length > 0 ? issuePath.map(String).join(".") : "<root>";
}

function contentFingerprint(item: BlitzBankItem): string {
  return JSON.stringify([item.type, item.tier, item.payload, item.answer]);
}

/**
 * Validates parsed draft items with the Zod contract, then applies the bank
 * rules a schema cannot express (PRD §6): every stored answer must equal the
 * answer recomputed independently from the machine metadata, the tier label
 * must match the difficulty metadata, and UUIDs or content must not repeat
 * across files.
 */
export function createBlitzValidationReport(
  files: readonly BlitzFileInput[],
): BlitzValidationReport {
  const issues: ValidationIssue[] = [];
  const items: ValidatedBlitzFile[] = [];
  const firstId = new Map<string, string>();
  const firstContent = new Map<string, string>();

  for (const file of files) {
    const parsed = blitzBankItemSchema.safeParse(file.input);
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
        message: `Duplicate question UUID; already used by ${previousIdFile}`,
      });
    } else {
      firstId.set(idKey, file.filePath);
    }

    const contentKey = contentFingerprint(item);
    const previousContentFile = firstContent.get(contentKey);
    if (previousContentFile) {
      issues.push({
        filePath: file.filePath,
        path: "payload",
        message: `Duplicate question content; already used by ${previousContentFile}`,
      });
    } else {
      firstContent.set(contentKey, file.filePath);
    }

    const recomputed = recomputeAnswer(item);
    if (recomputed !== item.answer) {
      issues.push({
        filePath: file.filePath,
        path: "answer",
        message:
          recomputed === null
            ? "The machine metadata does not determine a well-formed answer"
            : `The stored answer does not match the independently recomputed answer "${recomputed}"`,
      });
    }

    if (!blitzTierMatchesDifficulty(item)) {
      issues.push({
        filePath: file.filePath,
        path: "tier",
        message: "The tier label does not match the question's difficulty metadata",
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
      throw new Error(`Speed blitz path does not exist: ${inputPath}`);
    }
    throw error;
  }

  if (inputStat.isFile()) {
    return [inputPath];
  }
  if (!inputStat.isDirectory()) {
    throw new Error(`Speed blitz path is not a file or directory: ${inputPath}`);
  }

  return (await readdir(inputPath))
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort()
    .map((fileName) => path.join(inputPath, fileName));
}

/** Reads one JSON draft file or all JSON files in a directory. */
export async function validateBlitzPath(
  inputPath: string,
): Promise<BlitzValidationReport> {
  const filePaths = await listJsonFiles(inputPath);
  if (filePaths.length === 0) {
    return {
      fileCount: 0,
      items: [],
      issues: [
        {
          filePath: inputPath,
          path: "<root>",
          message: "No JSON speed blitz files were found",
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

  const files: BlitzFileInput[] = [];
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

  const report = createBlitzValidationReport(files);
  return {
    fileCount: filePaths.length,
    items: report.items,
    issues: [...readIssues, ...report.issues],
  };
}

/** Formats deterministic operator-facing lines for a validation report. */
export function formatBlitzValidationReport(
  report: BlitzValidationReport,
  baseDirectory: string = process.cwd(),
): string[] {
  if (report.issues.length === 0) {
    return [
      `Speed blitz validation passed: ${report.items.length} question(s) across ${report.fileCount} file(s).`,
    ];
  }

  const lines = [
    `Speed blitz validation failed: ${report.issues.length} issue(s) across ${report.fileCount} file(s).`,
  ];
  for (const issue of report.issues) {
    const displayPath = path.relative(baseDirectory, issue.filePath) || issue.filePath;
    lines.push(`  - ${displayPath} [${issue.path}]: ${issue.message}`);
  }
  return lines;
}
