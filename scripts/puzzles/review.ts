import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment, type PuzzleUsage } from "./import-puzzles";
import {
  formatPuzzleForReview,
  formatPuzzleReviewSummary,
  parseReviewablePuzzle,
  parseReviewCliArgs,
  REVIEW_CHECKLIST,
  type ReviewablePuzzle,
} from "./review-puzzles";

const checklistUsage = REVIEW_CHECKLIST.map(
  (item) => `  ${item.flag}   ${item.requirement}`,
).join("\n");

const USAGE = `Usage:
  npm run puzzles:review [-- --usage <bank|daily>]   List draft puzzles waiting for review.
  npm run puzzles:review -- --list [--usage <bank|daily>]
  npm run puzzles:review -- --summary [--usage <bank|daily>]
                                                     Summarize pending drafts by usage.
  npm run puzzles:review -- --approve <uuid> \\
    --confirm-msa --confirm-grouping --confirm-labels \\
    --confirm-difficulty --confirm-safety

Approve one reviewed puzzle. Every checklist point must be confirmed
separately; a single generic switch is intentionally not accepted.

Checklist (docs/PRD.md §6):
${checklistUsage}

Approval changes status from draft to approved only. publish_date stays NULL
and no puzzle is scheduled or published by this command. Requires SUPABASE_URL
and SUPABASE_SERVICE_ROLE_KEY.`;

const approvedRowSchema = z.strictObject({
  id: z.uuid(),
  status: z.enum(["draft", "approved"]),
  usage: z.enum(["bank", "daily"]),
  publish_date: z.iso.date().nullable(),
});

const serverClientOptions = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;

function createReviewClient(environment: {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}): SupabaseClient<Database> {
  return createClient<Database>(
    environment.SUPABASE_URL,
    environment.SUPABASE_SERVICE_ROLE_KEY,
    serverClientOptions,
  );
}

async function fetchDraftPuzzles(
  client: SupabaseClient<Database>,
  usage?: PuzzleUsage,
): Promise<ReviewablePuzzle[]> {
  let query = client
    .from("puzzles")
    .select("id,type,payload,status,usage,publish_date")
    .eq("type", "word_connections")
    .eq("status", "draft")
    .is("publish_date", null);

  if (usage !== undefined) {
    query = query.eq("usage", usage);
  }

  const { data, error } = await query
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw new Error(`Unable to list draft puzzles: ${error.message}`);
  }

  return data.map((row) => parseReviewablePuzzle(row));
}

async function listReviewablePuzzles(
  client: SupabaseClient<Database>,
  usage?: PuzzleUsage,
): Promise<void> {
  const puzzles = await fetchDraftPuzzles(client, usage);
  if (puzzles.length === 0) {
    console.log("No draft puzzles are waiting for review.");
    return;
  }

  console.log(`Draft puzzles waiting for review: ${puzzles.length}`);
  for (const { id, usage: rowUsage, payload } of puzzles) {
    console.log(`\nPuzzle ${id} [${rowUsage}]`);
    for (const line of formatPuzzleForReview(payload)) {
      console.log(line);
    }
  }
}

async function summarizeReviewablePuzzles(
  client: SupabaseClient<Database>,
  usage?: PuzzleUsage,
): Promise<void> {
  const puzzles = await fetchDraftPuzzles(client, usage);
  if (puzzles.length === 0) {
    console.log("No draft puzzles are waiting for review.");
    return;
  }

  for (const line of formatPuzzleReviewSummary(puzzles)) {
    console.log(line);
  }
}

async function approveReviewedPuzzle(
  client: SupabaseClient<Database>,
  id: string,
): Promise<void> {
  const { data, error } = await client
    .from("puzzles")
    .select("id,type,payload,status,usage,publish_date")
    .eq("id", id)
    .eq("type", "word_connections")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to read puzzle ${id}: ${error.message}`);
  }
  if (data === null) {
    throw new Error(`No word_connections puzzle exists with id ${id}.`);
  }

  const { usage, payload } = parseReviewablePuzzle(data);
  console.log(
    `Approving puzzle ${id} [${usage}] after the five confirmed review points:`,
  );
  for (const line of formatPuzzleForReview(payload)) {
    console.log(line);
  }

  // The update only matches an unscheduled draft, so approval is atomic and can
  // never overwrite an approved or already scheduled row.
  const { data: updated, error: updateError } = await client
    .from("puzzles")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "draft")
    .is("publish_date", null)
    .select("id,status,usage,publish_date");

  if (updateError) {
    throw new Error(`Unable to approve puzzle ${id}: ${updateError.message}`);
  }
  if (updated === null || updated.length === 0) {
    throw new Error(
      `Puzzle ${id} was no longer an unscheduled draft; nothing was changed.`,
    );
  }

  const row = approvedRowSchema.safeParse(updated[0]);
  if (
    !row.success ||
    row.data.id !== id ||
    row.data.status !== "approved" ||
    row.data.publish_date !== null
  ) {
    throw new Error(`Supabase returned an unexpected approval result for ${id}.`);
  }

  console.log(`Approved puzzle ${id} [${row.data.usage}]. publish_date remains NULL.`);
}

async function main(): Promise<void> {
  const options = parseReviewCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createReviewClient(environment);
  switch (options.mode) {
    case "list":
      await listReviewablePuzzles(client, options.usage);
      return;
    case "summary":
      await summarizeReviewablePuzzles(client, options.usage);
      return;
    case "approve":
      await approveReviewedPuzzle(client, options.id);
      return;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
