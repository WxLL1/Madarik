import { z } from "zod";

import type { Puzzle } from "../../lib/game/schemas";
import { createPuzzleValidationReport, validatePuzzleContent } from "./validation";

export const PUZZLE_IMPORT_CHUNK_SIZE = 25;

export const puzzleUsageSchema = z.enum(["bank", "daily"]);
export type PuzzleUsage = z.infer<typeof puzzleUsageSchema>;

export interface DraftPuzzleRow {
  readonly id: string;
  readonly type: "word_connections";
  readonly payload: Puzzle;
  readonly status: "draft";
  readonly usage: PuzzleUsage;
  readonly publish_date: null;
}

export interface ExistingPuzzleReference {
  readonly id: string;
  readonly status: "draft" | "approved";
}

export interface ImportDraftPuzzlesOptions {
  readonly usage?: PuzzleUsage;
  /**
   * When true, drafts matching already-approved DB rows are added to
   * `skippedIds` instead of aborting the whole import.
   */
  readonly skipApproved?: boolean;
}

export interface ImportDraftPuzzlesResult {
  readonly imported: number;
  readonly skippedIds: readonly string[];
}

export interface ImportDraftPuzzlesDependencies {
  readonly findExisting: (
    ids: readonly string[],
  ) => Promise<readonly ExistingPuzzleReference[]>;
  readonly upsertDrafts: (rows: readonly DraftPuzzleRow[]) => Promise<void>;
}

/**
 * Revalidates local content, guards approved rows (refusing unless
 * `skipApproved` is set), and upserts remaining drafts in bounded chunks.
 * Approval and publication remain separate manual steps.
 */
export async function importDraftPuzzles(
  puzzles: readonly Puzzle[],
  dependencies: ImportDraftPuzzlesDependencies,
  options: ImportDraftPuzzlesOptions = {},
): Promise<ImportDraftPuzzlesResult> {
  if (puzzles.length === 0) {
    throw new Error("No puzzle drafts were provided for import.");
  }

  const usage: PuzzleUsage = options.usage ?? "bank";
  const skipApproved = options.skipApproved ?? false;

  const report = createPuzzleValidationReport(
    puzzles.map((puzzle) => ({ filePath: puzzle.id, input: puzzle })),
  );
  if (report.issues.length > 0) {
    throw new Error(
      `Refusing to import invalid drafts:\n${report.issues
        .map((issue) => `- ${issue.filePath} [${issue.path}]: ${issue.message}`)
        .join("\n")}`,
    );
  }

  const validatedPuzzles = report.puzzles.map((entry) =>
    validatePuzzleContent(entry.puzzle),
  );
  const existing = await dependencies.findExisting(
    validatedPuzzles.map((puzzle) => puzzle.id),
  );
  const approvedSet = new Set(
    existing
      .filter((puzzle) => puzzle.status === "approved")
      .map((puzzle) => puzzle.id),
  );

  if (approvedSet.size > 0 && !skipApproved) {
    throw new Error(
      `Refusing to import over approved puzzles: ${[...approvedSet].join(", ")}`,
    );
  }

  const skippedIds: string[] = [];
  const rows: DraftPuzzleRow[] = [];
  for (const puzzle of validatedPuzzles) {
    if (approvedSet.has(puzzle.id)) {
      skippedIds.push(puzzle.id);
      continue;
    }
    rows.push({
      id: puzzle.id,
      type: puzzle.type,
      payload: puzzle,
      status: "draft",
      usage,
      publish_date: null,
    });
  }

  for (let offset = 0; offset < rows.length; offset += PUZZLE_IMPORT_CHUNK_SIZE) {
    await dependencies.upsertDrafts(
      rows.slice(offset, offset + PUZZLE_IMPORT_CHUNK_SIZE),
    );
  }

  return {
    imported: rows.length,
    skippedIds,
  };
}

const environmentSchema = z.object({
  SUPABASE_URL: z.string().trim().pipe(z.url()),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(20),
});

export interface PuzzleImportEnvironment {
  readonly SUPABASE_URL: string;
  readonly SUPABASE_SERVICE_ROLE_KEY: string;
}

/**
 * Import runs outside the Next.js server, so it validates only the secrets it
 * needs instead of loading the application's complete server environment.
 */
export function parsePuzzleImportEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): PuzzleImportEnvironment {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(
      `Invalid puzzle import environment. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:\n${z.prettifyError(parsed.error)}`,
    );
  }

  assertServiceRoleKey(parsed.data.SUPABASE_SERVICE_ROLE_KEY);
  return parsed.data;
}

function assertServiceRoleKey(key: string): void {
  if (key.startsWith("sb_secret_")) {
    return;
  }

  const parts = key.split(".");
  if (parts.length !== 3) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must be a legacy service_role JWT or an sb_secret_ key.",
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8"));
  } catch {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY contains an invalid JWT payload.");
  }

  const parsedPayload = z.object({ role: z.string() }).passthrough().safeParse(payload);
  if (!parsedPayload.success || parsedPayload.data.role !== "service_role") {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must have the service_role role; an anon or publishable key is not accepted.",
    );
  }
}
