import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import { DEFAULT_LOGIC_DRAFT_DIRECTORY } from "./scaffold";
import {
  LOGIC_IMPORT_CHUNK_SIZE,
  importLogicDrafts,
  type ExistingLogicPuzzle,
  type ExistingLogicTitleRow,
  type LogicDraftRow,
} from "./import-puzzles";
import { formatLogicValidationReport, validateLogicPath } from "./validation";

const USAGE = `Usage: npm run logic-grid:import -- [--skip-approved] [--path <directory>]

Validates scripts/logic-grid/drafts (or --path), skips content the bank already
holds, and inserts the rest in chunks into logic_puzzles with status "draft" and
the pinned per-size xp_reward always. Approved bank content is never duplicated
or overwritten; by default, colliding with already-approved content aborts the
import unless --skip-approved is passed. Requires SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY.`;

const EXISTING_PAGE_SIZE = 1000;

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

const existingLogicTitleSchema = z.array(
  z.strictObject({
    id: z.number().int().positive(),
    status: z.enum(["draft", "approved"]),
    payload: z.object({
      title: z.string(),
    }),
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
  const collected: ExistingLogicPuzzle[] = [];

  for (let offset = 0; ; offset += EXISTING_PAGE_SIZE) {
    const { data, error } = await client
      .from("logic_puzzles")
      .select("id,size,payload,solution,xp_reward,status")
      .in("size", [...sizes])
      .order("id", { ascending: true })
      .range(offset, offset + EXISTING_PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Unable to check existing logic puzzles: ${error.message}`);
    }

    const parsed = existingLogicSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(
        `Supabase returned an unexpected logic puzzle status payload:\n${z.prettifyError(parsed.error)}`,
      );
    }

    collected.push(...parsed.data);
    if (parsed.data.length < EXISTING_PAGE_SIZE) {
      break;
    }
  }

  return collected;
}

async function findAllLogicTitles(
  client: SupabaseClient<Database>,
): Promise<ExistingLogicTitleRow[]> {
  const collected: ExistingLogicTitleRow[] = [];

  for (let offset = 0; ; offset += EXISTING_PAGE_SIZE) {
    const { data, error } = await client
      .from("logic_puzzles")
      .select("id,status,payload")
      .order("id", { ascending: true })
      .range(offset, offset + EXISTING_PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Unable to check existing logic puzzle titles: ${error.message}`);
    }

    const parsed = existingLogicTitleSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(
        `Supabase returned an unexpected logic puzzle title payload:\n${z.prettifyError(parsed.error)}`,
      );
    }

    for (const row of parsed.data) {
      collected.push({
        id: row.id,
        status: row.status,
        title: row.payload.title,
      });
    }
    if (parsed.data.length < EXISTING_PAGE_SIZE) {
      break;
    }
  }

  return collected;
}

async function insertDraftLogicPuzzles(
  client: SupabaseClient<Database>,
  rows: readonly LogicDraftRow[],
): Promise<void> {
  for (let offset = 0; offset < rows.length; offset += LOGIC_IMPORT_CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + LOGIC_IMPORT_CHUNK_SIZE);
    const { error } = await client.from("logic_puzzles").insert([...chunk]);
    if (error) {
      throw new Error(`Unable to import logic grid drafts: ${error.message}`);
    }
  }
}

interface ImportCliOptions {
  readonly help: boolean;
  readonly skipApproved: boolean;
  readonly inputPath: string;
}

function parseImportCliArgs(args: readonly string[]): ImportCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      help: { type: "boolean", short: "h", default: false },
      "skip-approved": { type: "boolean", default: false },
      path: { type: "string" },
    },
    allowPositionals: false,
    strict: true,
  });

  const rawPath = values.path?.trim();
  if (rawPath !== undefined && rawPath.length === 0) {
    throw new Error("--path must be a non-empty directory path when provided.");
  }

  return {
    help: values.help,
    skipApproved: values["skip-approved"],
    inputPath:
      rawPath === undefined ? DEFAULT_LOGIC_DRAFT_DIRECTORY : path.resolve(rawPath),
  };
}

async function main(): Promise<void> {
  const options = parseImportCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const report = await validateLogicPath(options.inputPath);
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
  const result = await importLogicDrafts(
    items,
    {
      findExistingBySizes: (sizes) => findExistingLogicPuzzles(client, sizes),
      findExistingTitles: () => findAllLogicTitles(client),
      insertDrafts: (rows) => insertDraftLogicPuzzles(client, rows),
    },
    { skipApproved: options.skipApproved },
  );

  console.log(
    `Imported ${result.inserted} new logic grid draft(s), skipped ${result.skippedIds.length} already-banked draft(s). No puzzle was approved.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
