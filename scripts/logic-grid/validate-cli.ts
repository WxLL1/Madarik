import { parseArgs } from "node:util";

import { DEFAULT_LOGIC_DRAFT_DIRECTORY } from "./scaffold";
import { formatLogicValidationReport, validateLogicPath } from "./validation";

const USAGE = `Usage: npm run logic-grid:validate -- [--path <file-or-directory>]

Validates logic grid drafts with Zod: grid structure, unique normalized titles,
MSA clue texts matching machine relations, Western digits (no English or
excessive tashkeel), the clue-count window, every clue holding on the stored
solution, and the exhaustive uniqueness proof. Also rejects duplicate UUIDs,
solutions, or payloads across files. The default path is scripts/logic-grid/drafts.`;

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
    path: values.path ?? DEFAULT_LOGIC_DRAFT_DIRECTORY,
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

    const report = await validateLogicPath(options.path);
    const lines = formatLogicValidationReport(report);
    if (report.issues.length > 0) {
      for (const line of lines) {
        writers.error(line);
      }
      return 1;
    }

    writers.log(lines[0] ?? "Logic grid validation passed.");
    return 0;
  } catch (error) {
    writers.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
