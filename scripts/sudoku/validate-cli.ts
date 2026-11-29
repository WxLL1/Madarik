import { parseArgs } from "node:util";

import { DEFAULT_SUDOKU_DRAFT_DIRECTORY } from "./generation";
import { formatSudokuValidationReport, validateSudokuPath } from "./validation";

const USAGE = `Usage: npm run sudoku:validate -- [--path <file-or-directory>]

Validates sudoku drafts with Zod, checks the clue-count window of each size,
proves each puzzle's solution unique with the backtracking solver, and rejects
duplicate UUIDs, solutions, or givens across files. The default path is
scripts/sudoku/drafts.`;

interface ValidationCliWriters {
  readonly log: (message: string) => void;
  readonly error: (message: string) => void;
}

const defaultWriters: ValidationCliWriters = {
  log: console.log,
  error: console.error,
};

function parseValidationCliArgs(args: readonly string[]): {
  readonly help: boolean;
  readonly path: string;
} {
  const { values } = parseArgs({
    args,
    options: {
      path: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  return {
    help: values.help,
    path: values.path ?? DEFAULT_SUDOKU_DRAFT_DIRECTORY,
  };
}

/** Returns the process exit code instead of mutating global process state. */
export async function runValidationCli(
  args: readonly string[],
  writers: ValidationCliWriters = defaultWriters,
): Promise<number> {
  try {
    const options = parseValidationCliArgs(args);
    if (options.help) {
      writers.log(USAGE);
      return 0;
    }

    const report = await validateSudokuPath(options.path);
    const lines = formatSudokuValidationReport(report);
    if (report.issues.length > 0) {
      for (const line of lines) {
        writers.error(line);
      }
      return 1;
    }

    writers.log(lines[0] ?? "Sudoku validation passed.");
    return 0;
  } catch (error) {
    writers.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
