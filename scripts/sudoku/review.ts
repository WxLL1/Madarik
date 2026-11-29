import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import {
  formatSudokuForReview,
  parseReviewableSudoku,
  parseReviewCliArgs,
  SUDOKU_REVIEW_CHECKLIST,
} from "./review-puzzles";

const checklistUsage = SUDOKU_REVIEW_CHECKLIST.map(
  (item) => `  ${item.flag}   ${item.requirement}`,
).join("\n");

const USAGE = `Usage:
  npm run sudoku:review                    List draft puzzles waiting for review.
  npm run sudoku:review -- --list          Same as the default listing.
  npm run sudoku:review -- --approve <id> \\
    --confirm-givens --confirm-difficulty --confirm-playability

Approve one reviewed sudoku puzzle by its numeric sudoku_puzzles id. Every
checklist point must be confirmed separately; a single generic switch is
intentionally not accepted.

Checklist:
${checklistUsage}

Approval changes status from draft to approved only; the bank has no publish
date to schedule. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const approvedRowSchema = z.strictObject({
  id: z.number().int().positive(),
  status: z.enum(["draft", "approved"]),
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

async function listReviewableSudokus(client: SupabaseClient<Database>): Promise<void> {
  const { data, error } = await client
    .from("sudoku_puzzles")
    .select("id,size,payload,solution,status")
    .eq("status", "draft")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw new Error(`Unable to list draft sudoku puzzles: ${error.message}`);
  }

  const puzzles = data.map((row) => parseReviewableSudoku(row));
  if (puzzles.length === 0) {
    console.log("No draft sudoku puzzles are waiting for review.");
    return;
  }

  console.log(`Draft sudoku puzzles waiting for review: ${puzzles.length}`);
  for (const { id, content } of puzzles) {
    console.log(`\nSudoku puzzle ${id}`);
    for (const line of formatSudokuForReview(content)) {
      console.log(line);
    }
  }
}

async function approveReviewedSudoku(
  client: SupabaseClient<Database>,
  id: number,
): Promise<void> {
  const { data, error } = await client
    .from("sudoku_puzzles")
    .select("id,size,payload,solution,status")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to read sudoku puzzle ${id}: ${error.message}`);
  }
  if (data === null) {
    throw new Error(`No sudoku puzzle exists with id ${id}.`);
  }

  const { content } = parseReviewableSudoku(data);
  console.log(`Approving sudoku puzzle ${id} after the confirmed review points:`);
  for (const line of formatSudokuForReview(content)) {
    console.log(line);
  }

  // The update only matches a draft, so approval is atomic and can never
  // overwrite an approved row or a row that changed between read and write.
  const { data: updated, error: updateError } = await client
    .from("sudoku_puzzles")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id,status");

  if (updateError) {
    throw new Error(`Unable to approve sudoku puzzle ${id}: ${updateError.message}`);
  }
  if (updated === null || updated.length === 0) {
    throw new Error(`Sudoku puzzle ${id} was no longer a draft; nothing was changed.`);
  }

  const row = approvedRowSchema.safeParse(updated[0]);
  if (!row.success || row.data.id !== id || row.data.status !== "approved") {
    throw new Error(`Supabase returned an unexpected approval result for ${id}.`);
  }

  console.log(`Approved sudoku puzzle ${id}.`);
}

async function main(): Promise<void> {
  const options = parseReviewCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const environment = parsePuzzleImportEnvironment(process.env);
  const client = createReviewClient(environment);
  if (options.mode === "list") {
    await listReviewableSudokus(client);
    return;
  }

  await approveReviewedSudoku(client, options.id);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
