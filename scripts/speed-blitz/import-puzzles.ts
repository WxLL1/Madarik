import {
  blitzQuestionContentSchema,
  type BlitzBankItem,
  type BlitzQuestionTier,
} from "../../lib/game/speed-blitz";
import { createBlitzValidationReport } from "./validation";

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
 * drafts the bank already holds, and inserts the rest as one all-draft batch.
 * The row shape is exactly blitz_questions': type, tier, payload, answer,
 * status — the serial id is the database's. Approval stays a separate manual
 * step.
 */
export async function importBlitzDrafts(
  items: readonly BlitzBankItem[],
  dependencies: ImportBlitzDraftsDependencies,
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

  const existingFingerprints = existing.map((row) => {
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
    return {
      id: row.id,
      status: row.status,
      fingerprint: contentFingerprint(parsed.data),
    };
  });

  const approvedCollisions = items
    .filter((item) =>
      existingFingerprints.some(
        (row) =>
          row.status === "approved" && row.fingerprint === contentFingerprint(item),
      ),
    )
    .map((item) => item.id);
  if (approvedCollisions.length > 0) {
    throw new Error(
      `Refusing to import content already approved in the bank: ${approvedCollisions.join(", ")}`,
    );
  }

  const rows: BlitzDraftRow[] = [];
  const skippedIds: string[] = [];
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.some((row) => row.fingerprint === fingerprint)) {
      skippedIds.push(item.id);
      continue;
    }
    rows.push({
      type: item.type,
      tier: item.tier,
      payload: item.payload,
      answer: item.answer,
      status: "draft",
    });
  }

  if (rows.length > 0) {
    await dependencies.insertDrafts(rows);
  }
  return { inserted: rows.length, skippedIds };
}
