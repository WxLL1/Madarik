import path from "node:path";

import {
  DEFAULT_DRAFT_DIRECTORY,
  generatePuzzleDrafts,
  parseGenerationCliArgs,
} from "./generation";

const USAGE = `Usage: npm run puzzles:generate -- [--count <n>] [--seed <seed>] [--output <directory>]

Assembles unique Word Connections puzzle drafts offline from the curated MSA
group bank (scripts/puzzles/bank.ts) and writes one <uuid>.json file per puzzle
to scripts/puzzles/drafts/, or to --output when provided.

No AI API, network access, or environment variables are required.`;

async function main(): Promise<void> {
  const options = parseGenerationCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const filePaths = await generatePuzzleDrafts({
    count: options.count,
    seed: options.seed,
    outputDirectory: options.output,
  });

  console.log(
    `Created ${filePaths.length} draft puzzle(s) from the question bank in ${options.output ?? DEFAULT_DRAFT_DIRECTORY}`,
  );
  for (const filePath of filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
