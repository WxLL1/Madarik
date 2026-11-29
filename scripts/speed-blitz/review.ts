import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import {
  BLITZ_REVIEW_CHECKLIST,
  formatBlitzForReview,
  parseReviewableBlitz,
  parseReviewCliArgs,
} from "./review-puzzles";

const checklistUsage = BLITZ_REVIEW_CHECKLIST.map(
  (item) => `  ${item.flag}   ${item.requirement}`,
).join("\n");

const USAGE = `Usage:
  npm run speed-blitz:review                 List draft questions waiting for review.
  npm run speed-blitz:review -- --list       Same as the default listing.
  npm run speed-blitz:review -- --approve <id> \\\\
    --confirm-msa --confirm-answer --confirm-tier

Approve one reviewed speed blitz question by its numeric blitz_questions id.
Every checklist point must be confirmed separately; a single generic switch is
intentionally not accepted.

Checklist (docs/PRD.md §6):
${checklistUsage}

Approval changes status from draft to approved only. Requires SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY.`;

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

async function listReviewableBlitzQuestions(
  client: SupabaseClient<Database>,
): Promise<void> {
  const { data, error } = await client
    .from("blitz_questions")
    .select("id,type,tier,payload,answer,status")
    .eq("status", "draft")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw new Error(`Unable to list draft blitz questions: ${error.message}`);
  }

  const questions = data.map((row) => parseReviewableBlitz(row));
  if (questions.length === 0) {
    console.log("No draft blitz questions are waiting for review.");
    return;
  }

  console.log(`Draft blitz questions waiting for review: ${questions.length}`);
  for (const { id, content } of questions) {
    console.log(`\nBlitz question ${id}`);
    for (const line of formatBlitzForReview(content)) {
      console.log(line);
    }
  }
}

async function approveReviewedBlitzQuestion(
  client: SupabaseClient<Database>,
  id: number,
): Promise<void> {
  const { data, error } = await client
    .from("blitz_questions")
    .select("id,type,tier,payload,answer,status")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to read blitz question ${id}: ${error.message}`);
  }
  if (data === null) {
    throw new Error(`No blitz question exists with id ${id}.`);
  }

  const { content } = parseReviewableBlitz(data);
  console.log(`Approving blitz question ${id} after the confirmed review points:`);
  for (const line of formatBlitzForReview(content)) {
    console.log(line);
  }

  // The update only matches a draft, so approval is atomic and can never
  // overwrite an approved row or a row that changed between read and write.
  const { data: updated, error: updateError } = await client
    .from("blitz_questions")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id,status");

  if (updateError) {
    throw new Error(`Unable to approve blitz question ${id}: ${updateError.message}`);
  }
  if (updated === null || updated.length === 0) {
    throw new Error(`Blitz question ${id} was no longer a draft; nothing was changed.`);
  }

  const row = approvedRowSchema.safeParse(updated[0]);
  if (!row.success || row.data.id !== id || row.data.status !== "approved") {
    throw new Error(`Supabase returned an unexpected approval result for ${id}.`);
  }

  console.log(`Approved blitz question ${id}.`);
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
    await listReviewableBlitzQuestions(client);
    return;
  }

  await approveReviewedBlitzQuestion(client, options.id);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
