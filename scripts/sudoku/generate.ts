import path from "node:path";

import {
  DEFAULT_SUDOKU_DRAFT_DIRECTORY,
  generateSudokuDrafts,
  parseGenerationCliArgs,
} from "./generation";

const USAGE = `Usage: npm run sudoku:generate -- --size <4|6|9> --count <positive integer> --difficulty <1|2|3> [--output <directory>]

Generates sudoku drafts offline with a randomized backtracking generator and a
solver-verified unique solution (solver count = 1), and writes one JSON file
per puzzle to scripts/sudoku/drafts/, or to --output when provided. --difficulty
shapes the clue-count tier only; the bank stores no difficulty column.

No network access and no environment variables are required.`;

async function main(): Promise<void> {
  const options = parseGenerationCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const filePaths = await generateSudokuDrafts({
    size: options.size,
    count: options.count,
    difficulty: options.difficulty,
    outputDirectory: options.output,
  });

  console.log(
    `Created ${filePaths.length} sudoku draft(s) in ${options.output ?? DEFAULT_SUDOKU_DRAFT_DIRECTORY}`,
  );
  for (const filePath of filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
