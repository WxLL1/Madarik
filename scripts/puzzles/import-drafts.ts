import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { DEFAULT_DRAFT_DIRECTORY } from "./generation";
import {
  importDraftPuzzles,
  parsePuzzleImportEnvironment,
  type DraftPuzzleRow,
  type ExistingPuzzleReference,
} from "./import-puzzles";
import { formatValidationReport, validatePuzzlePath } from "./validation";

const USAGE = `Usage: npm run puzzles:import

Validates scripts/puzzles/drafts, then upserts every valid puzzle with status
"draft" and publish_date NULL. Approved puzzles are never overwritten or
auto-approved. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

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

function parseImportCliArgs(args: readonly string[]): boolean {
  const { values } = parseArgs({
    args,
    options: {
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });
  return values.help;
}

async function main(): Promise<void> {
  if (parseImportCliArgs(process.argv.slice(2))) {
    console.log(USAGE);
    return;
  }

  const report = await validatePuzzlePath(DEFAULT_DRAFT_DIRECTORY);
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
  const imported = await importDraftPuzzles(puzzles, {
    findExisting: (ids) => findExistingPuzzles(client, ids),
    upsertDrafts: (rows) => upsertDraftPuzzles(client, rows),
  });

  console.log(
    `Imported ${imported} puzzle draft(s). No puzzle was approved or published.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
