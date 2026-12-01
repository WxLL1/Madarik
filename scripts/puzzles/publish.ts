import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";

import type { Database } from "../../lib/supabase/database.types";
import {
  parsePuzzlePublishEnvironment,
  publishApprovedPuzzles,
  type ScheduledPuzzleRow,
} from "./publish-puzzles";

const USAGE = `Usage: npm run puzzles:publish

Schedules approved, unscheduled word_connections puzzles sequentially from
MADARIK_LAUNCH_DATE. Existing dates are preserved, drafts are never approved,
and duplicate dates or dates before launch abort the whole operation.
Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and MADARIK_LAUNCH_DATE.`;

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;

function createPublishClient(environment: {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}): SupabaseClient<Database> {
  return createClient<Database>(
    environment.SUPABASE_URL,
    environment.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
}

async function readPuzzleRows(
  client: SupabaseClient<Database>,
): Promise<readonly unknown[]> {
  const { data, error } = await client
    .from("puzzles")
    .select("id,type,payload,status,publish_date,created_at")
    .eq("type", "word_connections")
    .eq("usage", "daily")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw new Error(`Unable to read puzzles for publication: ${error.message}`);
  }
  return data;
}

async function upsertScheduledPuzzles(
  client: SupabaseClient<Database>,
  rows: readonly ScheduledPuzzleRow[],
): Promise<void> {
  // One INSERT ... ON CONFLICT statement: either every date is written or none is.
  const { error } = await client.from("puzzles").upsert([...rows], {
    onConflict: "id",
  });
  if (error) {
    throw new Error(`Unable to schedule approved puzzles: ${error.message}`);
  }
}

function parsePublishCliArgs(args: readonly string[]): boolean {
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
  if (parsePublishCliArgs(process.argv.slice(2))) {
    console.log(USAGE);
    return;
  }

  const environment = parsePuzzlePublishEnvironment(process.env);
  const client = createPublishClient(environment);
  const rows = await readPuzzleRows(client);
  const scheduled = await publishApprovedPuzzles(
    rows,
    environment.MADARIK_LAUNCH_DATE,
    { upsertScheduled: (assignments) => upsertScheduledPuzzles(client, assignments) },
  );

  if (scheduled.length === 0) {
    console.log("No approved unscheduled puzzles were found. No dates were changed.");
    return;
  }

  console.log(
    `Scheduled ${scheduled.length} approved puzzle(s) from ${scheduled[0]!.publish_date} through ${scheduled.at(-1)!.publish_date}. No draft was approved.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
