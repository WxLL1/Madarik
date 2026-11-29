import {
  LOGIC_XP_REWARD,
  logicPuzzleContentSchema,
  type LogicBankItem,
  type LogicGridSize,
} from "../../lib/game/logic-grid";
import { createLogicValidationReport } from "./validation";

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

export interface ImportLogicDraftsResult {
  readonly inserted: number;
  readonly skippedIds: readonly string[];
}

export interface ImportLogicDraftsDependencies {
  readonly findExistingBySizes: (
    sizes: readonly LogicGridSize[],
  ) => Promise<readonly ExistingLogicPuzzle[]>;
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
 * Revalidates every draft, refuses to duplicate approved bank content, skips
 * drafts the bank already holds, and inserts the rest as one all-draft batch
 * carrying the pinned per-size xp_reward (PRD §5.7). Approval stays a separate
 * manual step.
 */
export async function importLogicDrafts(
  items: readonly LogicBankItem[],
  dependencies: ImportLogicDraftsDependencies,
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

  const existingFingerprints = existing.map((row) => {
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

  const rows: LogicDraftRow[] = [];
  const skippedIds: string[] = [];
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.some((row) => row.fingerprint === fingerprint)) {
      skippedIds.push(item.id);
      continue;
    }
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

  if (rows.length > 0) {
    await dependencies.insertDrafts(rows);
  }
  return { inserted: rows.length, skippedIds };
}
