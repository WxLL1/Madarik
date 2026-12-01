import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import { DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY } from "./generation";
import {
  BLITZ_IMPORT_CHUNK_SIZE,
  importBlitzDrafts,
  type BlitzDraftRow,
  type ExistingBlitzQuestion,
} from "./import-puzzles";
import { formatBlitzValidationReport, validateBlitzPath } from "./validation";

const USAGE = `Usage: npm run speed-blitz:import -- [--skip-approved] [--path <directory>]

Validates scripts/speed-blitz/drafts (or --path), skips content the bank
already holds, and inserts the rest into blitz_questions with status "draft".
Approved bank content is never duplicated or overwritten; by default, colliding
with already-approved content aborts the import unless --skip-approved is
passed. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const existingBlitzSchema = z.array(
  z.strictObject({
    id: z.number().int().positive(),
    type: z.string(),
    tier: z.number().int(),
    payload: z.unknown(),
    answer: z.string(),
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

const EXISTING_PAGE_SIZE = 1000;

async function findExistingBlitzQuestions(
  client: SupabaseClient<Database>,
  types: readonly string[],
): Promise<ExistingBlitzQuestion[]> {
  const collected: ExistingBlitzQuestion[] = [];
  for (let offset = 0; ; offset += EXISTING_PAGE_SIZE) {
    const { data, error } = await client
      .from("blitz_questions")
      .select("id,type,tier,payload,answer,status")
      .in("type", [...types])
      .order("id", { ascending: true })
      .range(offset, offset + EXISTING_PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Unable to check existing blitz questions: ${error.message}`);
    }

    const parsed = existingBlitzSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(
        `Supabase returned an unexpected blitz question payload:\n${z.prettifyError(parsed.error)}`,
      );
    }

    collected.push(...parsed.data);
    if (parsed.data.length < EXISTING_PAGE_SIZE) {
      break;
    }
  }
  return collected;
}

async function insertDraftBlitzQuestions(
  client: SupabaseClient<Database>,
  rows: readonly BlitzDraftRow[],
): Promise<void> {
  for (let offset = 0; offset < rows.length; offset += BLITZ_IMPORT_CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + BLITZ_IMPORT_CHUNK_SIZE);
    const { error } = await client.from("blitz_questions").insert([...chunk]);
    if (error) {
      throw new Error(`Unable to import speed blitz drafts: ${error.message}`);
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
      rawPath === undefined
        ? DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY
        : path.resolve(rawPath),
  };
}

async function main(): Promise<void> {
  const options = parseImportCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const report = await validateBlitzPath(options.inputPath);
  if (report.issues.length > 0) {
    for (const line of formatBlitzValidationReport(report)) {
      console.error(line);
    }
    process.exitCode = 1;
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createImportClient(environment);
  const items = report.items.map((entry) => entry.item);
  const result = await importBlitzDrafts(
    items,
    {
      findExistingByTypes: (types) => findExistingBlitzQuestions(client, types),
      insertDrafts: (rows) => insertDraftBlitzQuestions(client, rows),
    },
    { skipApproved: options.skipApproved },
  );

  console.log(
    `Imported ${result.inserted} new speed blitz draft(s), skipped ${result.skippedIds.length} already-banked draft(s). No question was approved.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
