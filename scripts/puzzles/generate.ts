import path from "node:path";

import {
  DEFAULT_DRAFT_DIRECTORY,
  generatePuzzleDrafts,
  parseGenerationCliArgs,
} from "./generation";
import { requestOpenRouterPuzzleBatch } from "./openrouter";

const USAGE = `Usage: npm run puzzles:generate -- --count <multiple of 10> --difficulty <1|2|3|4> [--output <directory>] [--theme <Arabic guidance>]

Generates puzzle drafts through OpenRouter and writes one JSON file per puzzle
to scripts/puzzles/drafts/, or to --output when provided. --difficulty guides
overall authoring only; every puzzle still contains all four group difficulty
levels.

Required environment:
  OPENROUTER_API_KEY   OpenRouter API key (never use a NEXT_PUBLIC_ variable)
  OPENROUTER_MODEL     Model slug, for example deepseek/deepseek-v4.1-flash

Optional environment:
  OPENROUTER_BASE_URL  Overrides the default https://openrouter.ai/api/v1`;

function requireEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function main(): Promise<void> {
  const options = parseGenerationCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const apiKey = requireEnvironment("OPENROUTER_API_KEY");
  const model = requireEnvironment("OPENROUTER_MODEL");
  const baseUrl = process.env.OPENROUTER_BASE_URL?.trim() || undefined;
  const filePaths = await generatePuzzleDrafts({
    count: options.count,
    difficulty: options.difficulty,
    theme: options.theme,
    outputDirectory: options.output,
    requestBatch: ({ difficulty, theme, existingNormalizedWords, attempt }) =>
      requestOpenRouterPuzzleBatch({
        apiKey,
        model,
        baseUrl,
        difficulty,
        theme,
        existingNormalizedWords,
        attempt,
      }),
  });

  console.log(
    `Created ${filePaths.length} draft puzzles in ${options.output ?? DEFAULT_DRAFT_DIRECTORY}`,
  );
  for (const filePath of filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
