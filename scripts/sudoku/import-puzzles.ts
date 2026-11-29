import {
  sudokuPuzzleContentSchema,
  type SudokuBankItem,
  type SudokuSize,
} from "../../lib/game/sudoku";
import { createSudokuValidationReport } from "./validation";

export interface SudokuDraftRow {
  readonly size: SudokuSize;
  readonly payload: SudokuBankItem["payload"];
  readonly solution: SudokuBankItem["solution"];
  readonly status: "draft";
}

export interface ExistingSudokuPuzzle {
  readonly id: number;
  readonly size: number;
  readonly payload: unknown;
  readonly solution: unknown;
  readonly status: "draft" | "approved";
}

export interface ImportSudokuDraftsResult {
  readonly inserted: number;
  readonly skippedIds: readonly string[];
}

export interface ImportSudokuDraftsDependencies {
  readonly findExistingBySizes: (
    sizes: readonly SudokuSize[],
  ) => Promise<readonly ExistingSudokuPuzzle[]>;
  readonly insertDrafts: (rows: readonly SudokuDraftRow[]) => Promise<void>;
}

function contentFingerprint(item: {
  readonly size: number;
  readonly payload: { readonly givens: readonly number[] };
  readonly solution: readonly number[];
}): string {
  return JSON.stringify([item.size, item.payload.givens, item.solution]);
}

/**
 * Revalidates every draft, refuses to duplicate approved bank content, skips
 * drafts the bank already holds as drafts, and inserts the rest as one
 * all-draft batch. Approval stays a separate manual step.
 */
export async function importSudokuDrafts(
  items: readonly SudokuBankItem[],
  dependencies: ImportSudokuDraftsDependencies,
): Promise<ImportSudokuDraftsResult> {
  if (items.length === 0) {
    throw new Error("No sudoku drafts were provided for import.");
  }

  const report = createSudokuValidationReport(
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
    const parsed = sudokuPuzzleContentSchema.safeParse({
      size: row.size,
      payload: row.payload,
      solution: row.solution,
    });
    if (!parsed.success) {
      throw new Error(
        `Existing sudoku_puzzles row ${row.id} has invalid content; refusing to import against it.`,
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

  const rows: SudokuDraftRow[] = [];
  const skippedIds: string[] = [];
  for (const item of items) {
    const fingerprint = contentFingerprint(item);
    if (existingFingerprints.some((row) => row.fingerprint === fingerprint)) {
      skippedIds.push(item.id);
      continue;
    }
    rows.push({
      size: item.size,
      payload: { givens: item.payload.givens },
      solution: item.solution,
      status: "draft",
    });
  }

  if (rows.length > 0) {
    await dependencies.insertDrafts(rows);
  }
  return { inserted: rows.length, skippedIds };
}
