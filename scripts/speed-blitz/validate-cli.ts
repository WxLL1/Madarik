import { parseArgs } from "node:util";

import { DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY } from "./generation";
import { formatBlitzValidationReport, validateBlitzPath } from "./validation";

const USAGE = `Usage: npm run speed-blitz:validate -- [--path <file-or-directory>]

Validates speed blitz drafts with Zod: the four question shapes, four distinct
options, the answer being one of them, and Western digits. Then proves each
bank rule: the stored answer equals the answer recomputed independently from
the machine metadata, and the tier label matches the difficulty metadata.
Also rejects duplicate UUIDs or content across files. The default path is
scripts/speed-blitz/drafts.`;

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
    path: values.path ?? DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY,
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

    const report = await validateBlitzPath(options.path);
    const lines = formatBlitzValidationReport(report);
    if (report.issues.length > 0) {
      for (const line of lines) {
        writers.error(line);
      }
      return 1;
    }

    writers.log(lines[0] ?? "Speed blitz validation passed.");
    return 0;
  } catch (error) {
    writers.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
