import {
  LOGIC_XP_REWARD,
  logicPuzzleContentSchema,
  type LogicBankItem,
  type LogicGridSize,
} from "../../lib/game/logic-grid";
import { createLogicValidationReport, normalizeArabicKey } from "./validation";

export const LOGIC_IMPORT_CHUNK_SIZE = 25;

export interface LogicDraftRow {
  readonly size: LogicGridSize;
  readonly payload: LogicBankItem["payload"];
  readonly solution: LogicBankItem["solution"];
  readonly xp_reward: number;
  readonly status: "draft";
}

export interface ExistingLogicPuzzle {
  readonly id: number;
  readonly size: number;
  readonly payload: unknown;
  readonly solution: unknown;
  readonly xp_reward: number;
  readonly status: "draft" | "approved";
}

export interface ExistingLogicTitleRow {
  readonly id: number;
  readonly title: string;
  readonly status: "draft" | "approved";
}

export interface ImportLogicDraftsResult {
  readonly inserted: number;
  readonly skippedIds: readonly string[];
}

export interface ImportLogicDraftsOptions {
  /**
   * When true, drafts matching already-approved DB rows are added to
   * `skippedIds` instead of aborting the whole import (useful when staging a
   * cumulative drafts folder alongside previously approved batches).
   */
  readonly skipApproved?: boolean;
}

export interface ImportLogicDraftsDependencies {
  readonly findExistingBySizes: (
    sizes: readonly LogicGridSize[],
  ) => Promise<readonly ExistingLogicPuzzle[]>;
  readonly findExistingTitles?: () => Promise<readonly ExistingLogicTitleRow[]>;
  readonly insertDrafts: (rows: readonly LogicDraftRow[]) => Promise<void>;
}

function contentFingerprint(item: {
  readonly size: number;
  readonly payload: unknown;
  readonly solution: unknown;
}): string {
  return JSON.stringify([item.size, item.payload, item.solution]);
}

/**
 * Revalidates every draft, refuses to duplicate approved bank content unless
 * `skipApproved` is set, skips drafts the bank already holds, and inserts the
 * rest in bounded chunks of LOGIC_IMPORT_CHUNK_SIZE rows carrying the pinned
 * per-size xp_reward (PRD §5.7). Approval stays a separate manual step.
 */
export async function importLogicDrafts(
  items: readonly LogicBankItem[],
  dependencies: ImportLogicDraftsDependencies,
  options: ImportLogicDraftsOptions = {},
): Promise<ImportLogicDraftsResult> {
  if (items.length === 0) {
    throw new Error("No logic grid drafts were provided for import.");
  }

  const report = createLogicValidationReport(
    items.map((item) => ({ filePath: item.id, input: item })),
  );
  if (report.issues.length > 0) {
    throw new Error(
      `Refusing to import invalid drafts:\n${report.issues
        .map((issue) => `- ${issue.filePath} [${issue.path}]: ${issue.message}`)
        .join("\n")}`,
    );
  }

  const existing = await dependencies.findExistingBySizes([
    ...new Set(items.map((item) => item.size)),
  ]);

  const approvedFingerprints = new Set<string>();
  const existingFingerprints = new Set<string>();
  const existingTitles = new Map<
    string,
    { readonly id: number; readonly status: "draft" | "approved" }
  >();

  for (const row of existing) {
    const parsed = logicPuzzleContentSchema.safeParse({
      size: row.size,
      payload: row.payload,
      solution: row.solution,
    });
    if (!parsed.success) {
      throw new Error(
        `Existing logic_puzzles row ${row.id} has invalid content; refusing to import against it.`,
      );
    }
    const fingerprint = contentFingerprint(parsed.data);
    existingFingerprints.add(fingerprint);
    if (row.status === "approved") {
      approvedFingerprints.add(fingerprint);
    }
    existingTitles.set(normalizeArabicKey(parsed.data.payload.title), {
      id: row.id,
      status: row.status,
    });
  }

  if (dependencies.findExistingTitles !== undefined) {
    const titleRows = await dependencies.findExistingTitles();
    for (const row of titleRows) {
      const titleKey = normalizeArabicKey(row.title);
      if (!existingTitles.has(titleKey)) {
        existingTitles.set(titleKey, { id: row.id, status: row.status });
      }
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

  const rows: LogicDraftRow[] = [];
  const skippedIds: string[] = [];
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.has(fingerprint)) {
      skippedIds.push(item.id);
      continue;
    }
    const titleKey = normalizeArabicKey(item.payload.title);
    const titleCollision = existingTitles.get(titleKey);
    if (titleCollision !== undefined) {
      throw new Error(
        `Refusing to import logic draft ${item.id}: normalized title "${item.payload.title}" collides with existing bank row ${titleCollision.id} (${titleCollision.status}).`,
      );
    }
    existingFingerprints.add(fingerprint);
    existingTitles.set(titleKey, { id: rows.length + 1, status: "draft" });
    rows.push({
      size: item.size,
      payload: {
        title: item.payload.title,
        categories: item.payload.categories,
        clues: item.payload.clues,
      },
      solution: item.solution,
      xp_reward: LOGIC_XP_REWARD[item.size]!,
      status: "draft",
    });
  }

  for (let offset = 0; offset < rows.length; offset += LOGIC_IMPORT_CHUNK_SIZE) {
    await dependencies.insertDrafts(
      rows.slice(offset, offset + LOGIC_IMPORT_CHUNK_SIZE),
    );
  }
  return { inserted: rows.length, skippedIds };
}
