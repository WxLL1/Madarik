import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../../lib/supabase/database.types";
import { parsePuzzleImportEnvironment } from "../puzzles/import-puzzles";
import {
  LOGIC_REVIEW_CHECKLIST,
  approveLogicReviewBatch,
  assertUniqueApprovedLogicTitle,
  formatLogicBatchSummary,
  formatLogicForReview,
  parseReviewCliArgs,
  parseReviewableLogic,
  verifyReviewableLogicItem,
  type ExistingLogicTitle,
} from "./review-puzzles";

const DRAFT_PAGE_SIZE = 1000;

const checklistUsage = LOGIC_REVIEW_CHECKLIST.map(
  (item) => `  ${item.flag}   ${item.requirement}`,
).join("\n");

const USAGE = `Usage:
  npm run logic-grid:review                 List draft puzzles waiting for review.
  npm run logic-grid:review -- --list       Same as the default listing.
  npm run logic-grid:review -- --summary    Show batch totals plus every draft's clues and solution.
  npm run logic-grid:review -- --approve <id> \\
    --confirm-msa --confirm-solvable --confirm-fit
  npm run logic-grid:review -- --approve-batch \\
    --confirm-msa --confirm-solvable --confirm-fit

Approve one reviewed logic grid puzzle or an entire verified batch after
inspecting every puzzle's categories, clues, and solution. Every checklist
point must be confirmed separately; a single generic switch is intentionally
not accepted.

Checklist (docs/PRD.md §6):
${checklistUsage}

Approval changes status from draft to approved only (re-verifying schema,
unique solution, Arabic text hygiene, and clue-text ↔ relation matching first).
Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`;

const approvedRowSchema = z.strictObject({
  id: z.number().int().positive(),
  status: z.enum(["draft", "approved"]),
});

const approvedTitleRowSchema = z.array(
  z.strictObject({
    id: z.number().int().positive(),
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

async function fetchDraftLogicRows(
  client: SupabaseClient<Database>,
): Promise<unknown[]> {
  const rows: unknown[] = [];

  for (let offset = 0; ; offset += DRAFT_PAGE_SIZE) {
    const { data, error } = await client
      .from("logic_puzzles")
      .select("id,size,payload,solution,xp_reward,status")
      .eq("status", "draft")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + DRAFT_PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Unable to list draft logic puzzles: ${error.message}`);
    }

    rows.push(...data);
    if (data.length < DRAFT_PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

async function fetchApprovedLogicTitles(
  client: SupabaseClient<Database>,
): Promise<ExistingLogicTitle[]> {
  const titles: ExistingLogicTitle[] = [];

  for (let offset = 0; ; offset += DRAFT_PAGE_SIZE) {
    const { data, error } = await client
      .from("logic_puzzles")
      .select("id,payload")
      .eq("status", "approved")
      .order("id", { ascending: true })
      .range(offset, offset + DRAFT_PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Unable to check approved logic titles: ${error.message}`);
    }

    const parsed = approvedTitleRowSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(
        `Supabase returned an unexpected approved title payload:\n${z.prettifyError(parsed.error)}`,
      );
    }

    for (const row of parsed.data) {
      titles.push({ id: row.id, title: row.payload.title });
    }
    if (parsed.data.length < DRAFT_PAGE_SIZE) {
      break;
    }
  }

  return titles;
}

async function listReviewableLogicPuzzles(
  client: SupabaseClient<Database>,
): Promise<void> {
  const data = await fetchDraftLogicRows(client);
  const puzzles = data.map((row) => parseReviewableLogic(row));
  if (puzzles.length === 0) {
    console.log("No draft logic puzzles are waiting for review.");
    return;
  }

  console.log(`Draft logic puzzles waiting for review: ${puzzles.length}`);
  for (const { id, content } of puzzles) {
    console.log(`\nLogic puzzle ${id}`);
    for (const line of formatLogicForReview(content)) {
      console.log(line);
    }
  }
}

async function summarizeReviewableLogicPuzzles(
  client: SupabaseClient<Database>,
): Promise<void> {
  const data = await fetchDraftLogicRows(client);
  const puzzles = data.map((row) => parseReviewableLogic(row));
  if (puzzles.length === 0) {
    console.log("No draft logic puzzles are waiting for review.");
    return;
  }

  for (const line of formatLogicBatchSummary(puzzles)) {
    console.log(line);
  }
}

async function approveReviewedLogicPuzzle(
  client: SupabaseClient<Database>,
  id: number,
): Promise<void> {
  const { data, error } = await client
    .from("logic_puzzles")
    .select("id,size,payload,solution,xp_reward,status")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to read logic puzzle ${id}: ${error.message}`);
  }
  if (data === null) {
    throw new Error(`No logic puzzle exists with id ${id}.`);
  }

  const reviewable = verifyReviewableLogicItem(data);
  const approvedTitles = await fetchApprovedLogicTitles(client);
  assertUniqueApprovedLogicTitle(reviewable, approvedTitles);
  const { content } = reviewable;
  console.log(`Approving logic puzzle ${id} after the confirmed review points:`);
  for (const line of formatLogicForReview(content)) {
    console.log(line);
  }

  // The update only matches a draft, so approval is atomic and can never
  // overwrite an approved row or a row that changed between read and write.
  const { data: updated, error: updateError } = await client
    .from("logic_puzzles")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id,status");

  if (updateError) {
    throw new Error(`Unable to approve logic puzzle ${id}: ${updateError.message}`);
  }
  if (updated === null || updated.length === 0) {
    throw new Error(`Logic puzzle ${id} was no longer a draft; nothing was changed.`);
  }

  const row = approvedRowSchema.safeParse(updated[0]);
  if (!row.success || row.data.id !== id || row.data.status !== "approved") {
    throw new Error(`Supabase returned an unexpected approval result for ${id}.`);
  }

  console.log(`Approved logic puzzle ${id}.`);
}

async function approveDraftLogicBatch(client: SupabaseClient<Database>): Promise<void> {
  const result = await approveLogicReviewBatch({
    fetchDraftRows: () => fetchDraftLogicRows(client),
    fetchApprovedTitles: () => fetchApprovedLogicTitles(client),
    approveChunk: async (ids) => {
      const { data: updated, error: updateError } = await client
        .from("logic_puzzles")
        .update({ status: "approved" })
        .in("id", [...ids])
        .eq("status", "draft")
        .select("id,status");

      if (updateError) {
        throw new Error(`Unable to approve logic batch chunk: ${updateError.message}`);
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
    console.log("No draft logic puzzles are waiting for review.");
    return;
  }

  for (const line of formatLogicBatchSummary(result.items)) {
    console.log(line);
  }
  console.log(`Approved ${result.approved} draft logic puzzle(s).`);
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
    await listReviewableLogicPuzzles(client);
    return;
  }
  if (options.mode === "summary") {
    await summarizeReviewableLogicPuzzles(client);
    return;
  }
  if (options.mode === "approve-batch") {
    await approveDraftLogicBatch(client);
    return;
  }

  await approveReviewedLogicPuzzle(client, options.id);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
