import path from "node:path";

import {
  DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY,
  generateBlitzDrafts,
  parseGenerationCliArgs,
} from "./generation";

const USAGE = `Usage: npm run speed-blitz:generate -- [--per-tier <positive integer>] [--tier <all|1|2|3>] [--type <all|arithmetic|sequence|odd_one_out|pattern>] [--output <directory>]

Generates speed blitz question drafts offline with a seeded random source and
writes one JSON file per question to scripts/speed-blitz/drafts/, or to
--output when provided. Every question is four-option multiple-choice; the
stored answer is the exact text of the correct option, proven by the machine
metadata the validator recomputes. Defaults: 60 per tier across all three
tiers (180 questions) balanced over the four types.

No network access and no environment variables are required.`;

async function main(): Promise<void> {
  const options = parseGenerationCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const filePaths = await generateBlitzDrafts({
    perTier: options.perTier,
    tier: options.tier,
    type: options.type,
    outputDirectory: options.output,
  });

  console.log(
    `Created ${filePaths.length} speed blitz draft(s) in ${options.output ?? DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY}`,
  );
  for (const filePath of filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
