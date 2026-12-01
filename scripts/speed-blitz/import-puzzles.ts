import {
  blitzQuestionContentSchema,
  type BlitzBankItem,
  type BlitzQuestionTier,
} from "../../lib/game/speed-blitz";
import { createBlitzValidationReport } from "./validation";

export const BLITZ_IMPORT_CHUNK_SIZE = 250;

export interface BlitzDraftRow {
  readonly type: string;
  readonly tier: number;
  readonly payload: unknown;
  readonly answer: string;
  readonly status: "draft";
}

export interface ExistingBlitzQuestion {
  readonly id: number;
  readonly type: string;
  readonly tier: number;
  readonly payload: unknown;
  readonly answer: string;
  readonly status: "draft" | "approved";
}

export interface ImportBlitzDraftsResult {
  readonly inserted: number;
  readonly skippedIds: readonly string[];
}

export interface ImportBlitzDraftsOptions {
  /**
   * When true, drafts matching already-approved DB rows are added to
   * `skippedIds` instead of aborting the whole import (useful when staging a
   * cumulative drafts folder alongside previously approved batches).
   */
  readonly skipApproved?: boolean;
}

export interface ImportBlitzDraftsDependencies {
  readonly findExistingByTypes: (
    types: readonly string[],
  ) => Promise<readonly ExistingBlitzQuestion[]>;
  readonly insertDrafts: (rows: readonly BlitzDraftRow[]) => Promise<void>;
}

function contentFingerprint(item: {
  readonly type: string;
  readonly tier: number;
  readonly payload: unknown;
  readonly answer: string;
}): string {
  return JSON.stringify([item.type, item.tier, item.payload, item.answer]);
}

/**
 * Revalidates every draft, refuses to duplicate approved bank content, skips
 * drafts the bank already holds, and inserts the rest in bounded chunks of
 * BLITZ_IMPORT_CHUNK_SIZE rows with status "draft". Approval stays a separate
 * manual step.
 */
export async function importBlitzDrafts(
  items: readonly BlitzBankItem[],
  dependencies: ImportBlitzDraftsDependencies,
  options: ImportBlitzDraftsOptions = {},
): Promise<ImportBlitzDraftsResult> {
  if (items.length === 0) {
    throw new Error("No speed blitz drafts were provided for import.");
  }

  const report = createBlitzValidationReport(
    items.map((item) => ({ filePath: item.id, input: item })),
  );
  if (report.issues.length > 0) {
    throw new Error(
      `Refusing to import invalid drafts:\n${report.issues
        .map((issue) => `- ${issue.filePath} [${issue.path}]: ${issue.message}`)
        .join("\n")}`,
    );
  }

  const existing = await dependencies.findExistingByTypes([
    ...new Set(items.map((item) => item.type)),
  ]);

  const approvedFingerprints = new Set<string>();
  const existingFingerprints = new Set<string>();

  for (const row of existing) {
    const parsed = blitzQuestionContentSchema.safeParse({
      type: row.type,
      tier: row.tier as BlitzQuestionTier,
      payload: row.payload,
      answer: row.answer,
    });
    if (!parsed.success) {
      throw new Error(
        `Existing blitz_questions row ${row.id} has invalid content; refusing to import against it.`,
      );
    }
    const fingerprint = contentFingerprint(parsed.data);
    existingFingerprints.add(fingerprint);
    if (row.status === "approved") {
      approvedFingerprints.add(fingerprint);
    }
  }

  if (!options.skipApproved) {
    const approvedCollisions = items
      .filter((item) => approvedFingerprints.has(contentFingerprint(item)))
      .map((item) => item.id);
    if (approvedCollisions.length > 0) {
      throw new Error(
        `Refusing to import content already approved in the bank: ${approvedCollisions.join(", ")}`,
      );
    }
  }

  const rows: BlitzDraftRow[] = [];
  const skippedIds: string[] = [];
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.has(fingerprint)) {
      skippedIds.push(item.id);
      continue;
    }
    existingFingerprints.add(fingerprint);
    rows.push({
      type: item.type,
      tier: item.tier,
      payload: item.payload,
      answer: item.answer,
      status: "draft",
    });
  }

  for (let offset = 0; offset < rows.length; offset += BLITZ_IMPORT_CHUNK_SIZE) {
    await dependencies.insertDrafts(
      rows.slice(offset, offset + BLITZ_IMPORT_CHUNK_SIZE),
    );
  }

  return { inserted: rows.length, skippedIds };
}
