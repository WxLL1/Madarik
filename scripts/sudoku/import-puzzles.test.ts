import { describe, expect, it, vi } from "vitest";

import type { SudokuBankItem } from "../../lib/game/sudoku";
import { importSudokuDrafts } from "./import-puzzles";

const SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

const GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];

function swapDigits(grid: readonly number[], first: number, second: number): number[] {
  return grid.map((value) =>
    value === first ? second : value === second ? first : value,
  );
}

/** A second, genuinely different puzzle: digits 1 and 2 swapped on the first. */
function createItem(index: number): SudokuBankItem {
  return {
    id: `0b8dfad6-2f52-4c31-9ac4-1d6f0d9de4${String(index + 1).padStart(2, "0")}`,
    size: 4,
    payload: { givens: index % 2 === 0 ? [...GIVENS] : swapDigits(GIVENS, 1, 2) },
    solution: index % 2 === 0 ? [...SOLUTION] : swapDigits(SOLUTION, 1, 2),
  };
}

function createDependencies() {
  return {
    findExistingBySizes: vi.fn().mockResolvedValue([]),
    insertDrafts: vi.fn().mockResolvedValue(undefined),
  };
}

describe("importSudokuDrafts", () => {
  it("inserts every new draft as a draft row and reports nothing skipped", async () => {
    const items = [createItem(0), createItem(1)];
    const dependencies = createDependencies();

    const result = await importSudokuDrafts(items, dependencies);

    expect(result).toEqual({ inserted: 2, skippedIds: [] });
    expect(dependencies.findExistingBySizes).toHaveBeenCalledWith([4]);
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toEqual([
      {
        size: 4,
        payload: { givens: items[0]!.payload.givens },
        solution: items[0]!.solution,
        status: "draft",
      },
      {
        size: 4,
        payload: { givens: items[1]!.payload.givens },
        solution: items[1]!.solution,
        status: "draft",
      },
    ]);
  });

  it("skips drafts the bank already holds and inserts the rest", async () => {
    const banked = createItem(0);
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([
        {
          id: 31,
          size: 4,
          payload: banked.payload,
          solution: banked.solution,
          status: "draft",
        },
      ]),
      insertDrafts: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importSudokuDrafts([banked, createItem(1)], dependencies);

    expect(result.inserted).toBe(1);
    expect(result.skippedIds).toEqual([banked.id]);
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
  });

  it("refuses the whole import when identical content is already approved", async () => {
    const approved = createItem(0);
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([
        {
          id: 31,
          size: 4,
          payload: approved.payload,
          solution: approved.solution,
          status: "approved",
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(
      importSudokuDrafts([approved, createItem(1)], dependencies),
    ).rejects.toThrow("Refusing to import content already approved");
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses invalid drafts before querying the database", async () => {
    const broken = createItem(0);
    broken.payload.givens[0] = 9;
    const dependencies = createDependencies();

    await expect(importSudokuDrafts([broken], dependencies)).rejects.toThrow(
      "Refusing to import invalid drafts",
    );
    expect(dependencies.findExistingBySizes).not.toHaveBeenCalled();
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses to import against a malformed existing row", async () => {
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([
        {
          id: 31,
          size: 4,
          payload: { givens: "garbage" },
          solution: null,
          status: "draft",
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(importSudokuDrafts([createItem(0)], dependencies)).rejects.toThrow(
      "has invalid content",
    );
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("rejects an empty import", async () => {
    const dependencies = createDependencies();

    await expect(importSudokuDrafts([], dependencies)).rejects.toThrow(
      "No sudoku drafts",
    );
    expect(dependencies.findExistingBySizes).not.toHaveBeenCalled();
  });
});
