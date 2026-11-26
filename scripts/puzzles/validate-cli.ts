import { parseArgs } from "node:util";

import { DEFAULT_DRAFT_DIRECTORY } from "./generation";
import { formatValidationReport, validatePuzzlePath } from "./validation";

const USAGE = `Usage: npm run puzzles:validate -- [--path <file-or-directory>]

Validates puzzle drafts with Zod, checks four groups of four unique words,
normalized duplicates across files, difficulty order, and duplicate UUIDs.
The default path is scripts/puzzles/drafts.`;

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
    path: values.path ?? DEFAULT_DRAFT_DIRECTORY,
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

    const report = await validatePuzzlePath(options.path);
    const lines = formatValidationReport(report);
    if (report.issues.length > 0) {
      for (const line of lines) {
        writers.error(line);
      }
      return 1;
    }

    writers.log(lines[0] ?? "Puzzle validation passed.");
    return 0;
  } catch (error) {
    writers.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
