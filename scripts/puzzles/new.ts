import path from "node:path";

import { parseScaffoldCliArgs, scaffoldPuzzleDraft } from "./scaffold";

const USAGE = `Usage: npm run puzzles:new -- [--output <directory>]

Scaffolds one blank Word Connections puzzle draft as <uuid>.json in
scripts/puzzles/drafts/, or in --output when provided. The template
deliberately fails validation — its labels and words are empty — so fill in
real Modern Standard Arabic groups and run npm run puzzles:validate.

No network access and no environment variables are required.`;

async function main(): Promise<void> {
  const options = parseScaffoldCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const filePath = await scaffoldPuzzleDraft({
    outputDirectory: options.output,
  });

  console.log(`Scaffolded ${path.relative(process.cwd(), filePath)}`);
  console.log(
    "The draft intentionally fails validation until every Arabic label and word is authored; then run npm run puzzles:validate.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
