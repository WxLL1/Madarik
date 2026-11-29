import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import { DEFAULT_SUDOKU_DRAFT_DIRECTORY } from "./generation";
import {
  importSudokuDrafts,
  type ExistingSudokuPuzzle,
  type SudokuDraftRow,
} from "./import-puzzles";
import { formatSudokuValidationReport, validateSudokuPath } from "./validation";

const USAGE = `Usage: npm run sudoku:import

Validates scripts/sudoku/drafts, skips content the bank already holds, and
inserts the rest into sudoku_puzzles with status "draft" always. Approved bank
content is never duplicated or overwritten. Requires SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY.`;

const existingSudokuSchema = z.array(
  z.strictObject({
    id: z.number().int().positive(),
    size: z.number().int(),
    payload: z.unknown(),
    solution: z.unknown(),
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

async function findExistingSudokus(
  client: SupabaseClient<Database>,
  sizes: readonly number[],
): Promise<ExistingSudokuPuzzle[]> {
  const { data, error } = await client
    .from("sudoku_puzzles")
    .select("id,size,payload,solution,status")
    .in("size", [...sizes]);
  if (error) {
    throw new Error(`Unable to check existing sudoku puzzles: ${error.message}`);
  }

  const parsed = existingSudokuSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `Supabase returned an unexpected sudoku status payload:\n${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

async function insertDraftSudokus(
  client: SupabaseClient<Database>,
  rows: readonly SudokuDraftRow[],
): Promise<void> {
  const { error } = await client.from("sudoku_puzzles").insert([...rows]);
  if (error) {
    throw new Error(`Unable to import sudoku drafts: ${error.message}`);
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

  const report = await validateSudokuPath(DEFAULT_SUDOKU_DRAFT_DIRECTORY);
  if (report.issues.length > 0) {
    for (const line of formatSudokuValidationReport(report)) {
      console.error(line);
    }
    process.exitCode = 1;
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createImportClient(environment);
  const items = report.items.map((entry) => entry.item);
  const result = await importSudokuDrafts(items, {
    findExistingBySizes: (sizes) => findExistingSudokus(client, sizes),
    insertDrafts: (rows) => insertDraftSudokus(client, rows),
  });

  console.log(
    `Imported ${result.inserted} new sudoku draft(s), skipped ${result.skippedIds.length} already-banked draft(s). No puzzle was approved.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
