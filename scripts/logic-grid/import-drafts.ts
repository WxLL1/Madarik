import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import { DEFAULT_LOGIC_DRAFT_DIRECTORY } from "./scaffold";
import {
  importLogicDrafts,
  type ExistingLogicPuzzle,
  type LogicDraftRow,
} from "./import-puzzles";
import { formatLogicValidationReport, validateLogicPath } from "./validation";

const USAGE = `Usage: npm run logic-grid:import

Validates scripts/logic-grid/drafts, skips content the bank already holds, and
inserts the rest into logic_puzzles with status "draft" and the pinned
per-size xp_reward always. Approved bank content is never duplicated or
overwritten. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const existingLogicSchema = z.array(
  z.strictObject({
    id: z.number().int().positive(),
    size: z.number().int(),
    payload: z.unknown(),
    solution: z.unknown(),
    xp_reward: z.number().int(),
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

async function findExistingLogicPuzzles(
  client: SupabaseClient<Database>,
  sizes: readonly number[],
): Promise<ExistingLogicPuzzle[]> {
  const { data, error } = await client
    .from("logic_puzzles")
    .select("id,size,payload,solution,xp_reward,status")
    .in("size", [...sizes]);
  if (error) {
    throw new Error(`Unable to check existing logic puzzles: ${error.message}`);
  }

  const parsed = existingLogicSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `Supabase returned an unexpected logic puzzle status payload:\n${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

async function insertDraftLogicPuzzles(
  client: SupabaseClient<Database>,
  rows: readonly LogicDraftRow[],
): Promise<void> {
  const { error } = await client.from("logic_puzzles").insert([...rows]);
  if (error) {
    throw new Error(`Unable to import logic grid drafts: ${error.message}`);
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

  const report = await validateLogicPath(DEFAULT_LOGIC_DRAFT_DIRECTORY);
  if (report.issues.length > 0) {
    for (const line of formatLogicValidationReport(report)) {
      console.error(line);
    }
    process.exitCode = 1;
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createImportClient(environment);
  const items = report.items.map((entry) => entry.item);
  const result = await importLogicDrafts(items, {
    findExistingBySizes: (sizes) => findExistingLogicPuzzles(client, sizes),
    insertDrafts: (rows) => insertDraftLogicPuzzles(client, rows),
  });

  console.log(
    `Imported ${result.inserted} new logic grid draft(s), skipped ${result.skippedIds.length} already-banked draft(s). No puzzle was approved.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
