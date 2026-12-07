import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getRiyadhToday } from "../../lib/game/riyadh-date";
import type { Database } from "../../lib/supabase/database.types";
import {
  DEFAULT_MIN_BUFFER_DAYS,
  evaluateDailyBuffer,
  formatBufferReport,
  parseCheckBufferCliArgs,
} from "./check-buffer-logic";
import { parsePuzzleImportEnvironment } from "./import-puzzles";

const USAGE = `Usage: npm run puzzles:check-buffer -- [--min-days <n>]

Checks that today's Asia/Riyadh date and at least <n> (default ${DEFAULT_MIN_BUFFER_DAYS})
contiguous future days have approved usage='daily' word_connections puzzles.
Exits non-zero when the buffer drops below the threshold (PRD §6).
Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const PAGE_SIZE = 1000;

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;

function createCheckClient(environment: {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}): SupabaseClient<Database> {
  return createClient<Database>(
    environment.SUPABASE_URL,
    environment.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
}

async function fetchScheduledDailyPuzzles(
  client: SupabaseClient<Database>,
  today: string,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  let from = 0;

  for (;;) {
    const { data, error } = await client
      .from("puzzles")
      .select("id,status,usage,publish_date")
      .eq("type", "word_connections")
      .eq("usage", "daily")
      .eq("status", "approved")
      .gte("publish_date", today)
      .order("publish_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Unable to read scheduled daily puzzles: ${error.message}`);
    }

    rows.push(...data);
    if (data.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return rows;
}

async function main(): Promise<void> {
  const options = parseCheckBufferCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createCheckClient(environment);
  const today = getRiyadhToday(new Date());
  const rows = await fetchScheduledDailyPuzzles(client, today);
  const report = evaluateDailyBuffer(rows, today, options.minDays);

  for (const line of formatBufferReport(report)) {
    if (report.ok) {
      console.log(line);
    } else {
      console.error(line);
    }
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
