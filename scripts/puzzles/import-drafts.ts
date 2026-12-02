import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { DEFAULT_DRAFT_DIRECTORY } from "./generation";
import {
  importDraftPuzzles,
  parsePuzzleImportEnvironment,
  puzzleUsageSchema,
  type DraftPuzzleRow,
  type ExistingPuzzleReference,
  type PuzzleUsage,
} from "./import-puzzles";
import { formatValidationReport, validatePuzzlePath } from "./validation";

const USAGE = `Usage: npm run puzzles:import -- [--usage <bank|daily>] [--skip-approved] [--path <directory>]

Validates scripts/puzzles/drafts (or --path), then upserts every valid puzzle
with status "draft", usage ("bank" by default, or "daily"), and publish_date
NULL. Approved puzzles are never overwritten; by default, colliding with
already-approved rows aborts unless --skip-approved is passed.
Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const existingPuzzleSchema = z.array(
  z.strictObject({
    id: z.uuid(),
    status: z.enum(["draft", "approved"]),
  }),
);

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;

function createImportClient(environment: {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}): SupabaseClient<Database> {
  return createClient<Database>(
    environment.SUPABASE_URL,
    environment.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
}

async function findExistingPuzzles(
  client: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<ExistingPuzzleReference[]> {
  const { data, error } = await client
    .from("puzzles")
    .select("id,status")
    .in("id", ids);
  if (error) {
    throw new Error(`Unable to check existing puzzles: ${error.message}`);
  }

  const parsed = existingPuzzleSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `Supabase returned an unexpected puzzle status payload:\n${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

async function upsertDraftPuzzles(
  client: SupabaseClient<Database>,
  rows: readonly DraftPuzzleRow[],
): Promise<void> {
  const { error } = await client.from("puzzles").upsert([...rows], {
    onConflict: "id",
  });
  if (error) {
    throw new Error(`Unable to import puzzle drafts: ${error.message}`);
  }
}

export type ImportCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly usage: PuzzleUsage;
      readonly skipApproved: boolean;
      readonly draftPath: string;
    };

export function parseImportCliArgs(args: readonly string[]): ImportCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      usage: { type: "string" },
      "skip-approved": { type: "boolean", default: false },
      path: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const parsedUsage = puzzleUsageSchema.safeParse(values.usage ?? "bank");
  if (!parsedUsage.success) {
    throw new Error("--usage must be one of bank, daily.");
  }

  const draftPath = values.path?.trim();
  if (draftPath !== undefined && draftPath.length === 0) {
    throw new Error("--path must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    usage: parsedUsage.data,
    skipApproved: values["skip-approved"],
    draftPath: draftPath ? path.resolve(draftPath) : DEFAULT_DRAFT_DIRECTORY,
  };
}

async function main(): Promise<void> {
  const options = parseImportCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const report = await validatePuzzlePath(options.draftPath);
  if (report.issues.length > 0) {
    for (const line of formatValidationReport(report)) {
      console.error(line);
    }
    process.exitCode = 1;
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createImportClient(environment);
  const puzzles = report.puzzles.map((entry) => entry.puzzle);
  const result = await importDraftPuzzles(
    puzzles,
    {
      findExisting: (ids) => findExistingPuzzles(client, ids),
      upsertDrafts: (rows) => upsertDraftPuzzles(client, rows),
    },
    {
      usage: options.usage,
      skipApproved: options.skipApproved,
    },
  );

  const skippedNote =
    result.skippedIds.length > 0
      ? ` Skipped ${result.skippedIds.length} already-approved puzzle(s).`
      : "";
  console.log(
    `Imported ${result.imported} puzzle draft(s) with usage "${options.usage}".${skippedNote} No puzzle was approved or published.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
