import path from "node:path";

import { DEFAULT_LOGIC_DRAFT_DIRECTORY } from "./scaffold";
import {
  createSeededRandom,
  generateLogicSkeletons,
  parseSkeletonCliArgs,
} from "./skeleton-generator";

const USAGE = `Usage: npm run logic-grid:skeleton -- --size <3|4> [--count <positive integer>] [--seed <integer>] [--output <directory>] [--guide <file>]

Generates deterministic, unique-solution Logic Grid skeleton drafts offline with
minimal, non-redundant relations (is, isNot, together, apart) proven by
exhaustive enumeration (countSolutions = 1), deduplicated against existing
drafts in scripts/logic-grid/drafts/.

Draft clue texts remain empty so un-authored skeletons fail logic-grid:validate
until MSA topics, categories, items, and clues are filled in using the printed
(or --guide) human-readable relation descriptions.

No network access, AI API, or environment variables are required.`;

async function main(): Promise<void> {
  const options = parseSkeletonCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const result = await generateLogicSkeletons({
    size: options.size,
    count: options.count,
    outputDirectory: options.output,
    guideFilePath: options.guide,
    random: options.seed === undefined ? undefined : createSeededRandom(options.seed),
  });

  console.log(
    `Created ${result.filePaths.length} logic grid skeleton(s) in ${options.output ?? DEFAULT_LOGIC_DRAFT_DIRECTORY}`,
  );
  for (const filePath of result.filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
  if (result.guideFilePath) {
    console.log(
      `Guide written to ${path.relative(process.cwd(), result.guideFilePath)}`,
    );
  }
  console.log(
    "Skeletons intentionally fail logic-grid:validate until Arabic titles, categories, items, and clue texts are authored.",
  );
  for (const guide of result.guides) {
    console.log("");
    for (const line of guide) {
      console.log(line);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
