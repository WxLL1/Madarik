import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import {
  BLITZ_REVIEW_CHECKLIST,
  approveBlitzReviewBatch,
  formatBlitzBatchSummary,
  formatBlitzBatchSummaryLines,
  formatBlitzForReview,
  parseReviewCliArgs,
  parseReviewableBlitz,
  verifyReviewableBlitzItem,
} from "./review-puzzles";

const DRAFT_PAGE_SIZE = 1000;

const checklistUsage = BLITZ_REVIEW_CHECKLIST.map(
  (item) => `  ${item.flag}   ${item.requirement}`,
).join("\n");

const USAGE = `Usage:
  npm run speed-blitz:review                 List draft questions waiting for review.
  npm run speed-blitz:review -- --list       Same as the default listing.
  npm run speed-blitz:review -- --summary [--sample <n>]
                                             Show batch breakdown by tier/type and a review sample.
  npm run speed-blitz:review -- --approve <id> \\
    --confirm-msa --confirm-answer --confirm-tier
  npm run speed-blitz:review -- --approve-batch \\
    --confirm-msa --confirm-answer --confirm-tier

Approve one reviewed speed blitz question or an entire verified batch after
reviewing word pools, pattern cycles, and batch summaries/samples. Every
checklist point must be confirmed separately; a single generic switch is
intentionally not accepted.

Checklist (docs/PRD.md §6):
${checklistUsage}

Approval changes status from draft to approved only (batch approval re-verifies
schema, recomputeAnswer, and blitzTierMatchesDifficulty on every row first).
Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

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

async function fetchDraftBlitzRows(
  client: SupabaseClient<Database>,
): Promise<unknown[]> {
  const rows: unknown[] = [];

  for (let offset = 0; ; offset += DRAFT_PAGE_SIZE) {
    const { data, error } = await client
      .from("blitz_questions")
      .select("id,type,tier,payload,answer,status")
      .eq("status", "draft")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + DRAFT_PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Unable to list draft blitz questions: ${error.message}`);
    }

    rows.push(...data);
    if (data.length < DRAFT_PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

async function listReviewableBlitzQuestions(
  client: SupabaseClient<Database>,
): Promise<void> {
  const data = await fetchDraftBlitzRows(client);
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

async function summarizeReviewableBlitzQuestions(
  client: SupabaseClient<Database>,
  sampleSize: number,
): Promise<void> {
  const data = await fetchDraftBlitzRows(client);
  const questions = data.map((row) => parseReviewableBlitz(row));
  if (questions.length === 0) {
    console.log("No draft blitz questions are waiting for review.");
    return;
  }

  for (const line of formatBlitzBatchSummary(questions, sampleSize)) {
    console.log(line);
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

  const { content } = verifyReviewableBlitzItem(data);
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

async function approveDraftBlitzBatch(client: SupabaseClient<Database>): Promise<void> {
  const result = await approveBlitzReviewBatch({
    fetchDraftRows: () => fetchDraftBlitzRows(client),
    approveChunk: async (ids) => {
      const { data: updated, error: updateError } = await client
        .from("blitz_questions")
        .update({ status: "approved" })
        .in("id", [...ids])
        .eq("status", "draft")
        .select("id,status");

      if (updateError) {
        throw new Error(`Unable to approve blitz batch chunk: ${updateError.message}`);
      }
      if (updated === null) {
        return 0;
      }

      for (const entry of updated) {
        const parsed = approvedRowSchema.safeParse(entry);
        if (!parsed.success || parsed.data.status !== "approved") {
          throw new Error("Supabase returned an unexpected batch approval row.");
        }
      }

      return updated.length;
    },
  });

  if (result.approved === 0) {
    console.log("No draft blitz questions are waiting for review.");
    return;
  }

  for (const line of formatBlitzBatchSummaryLines(result.summary).slice(1)) {
    console.log(line);
  }
  console.log(`Approved ${result.approved} draft blitz question(s).`);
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
  if (options.mode === "summary") {
    await summarizeReviewableBlitzQuestions(client, options.sampleSize);
    return;
  }
  if (options.mode === "approve-batch") {
    await approveDraftBlitzBatch(client);
    return;
  }

  await approveReviewedBlitzQuestion(client, options.id);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
