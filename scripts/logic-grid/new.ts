import path from "node:path";

import { parseScaffoldCliArgs, scaffoldLogicDraft } from "./scaffold";

const USAGE = `Usage: npm run logic-grid:new -- --size <3|4> [--title <Arabic title>] [--output <directory>]

Scaffolds one blank logic grid draft as <uuid>.json in scripts/logic-grid/drafts/,
or in --output when provided. The template deliberately fails validation — its
clue texts are empty — so fill in a real Arabic title, category labels, items,
MSA clues with matching machine relations, and the unique solution, then run
logic-grid:validate.

No network access and no environment variables are required.`;

async function main(): Promise<void> {
  const options = parseScaffoldCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const filePath = await scaffoldLogicDraft({
    size: options.size,
    title: options.title,
    outputDirectory: options.output,
  });

  console.log(`Scaffolded ${path.relative(process.cwd(), filePath)}`);
  console.log(
    "The draft intentionally fails validation until every Arabic field is authored; then run npm run logic-grid:validate.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
