import { describe, expect, it } from "vitest";

import {
  applyOptimisticSudokuSolve,
  clearSudokuCell,
  countSudokuRemainingCells,
  createSudokuBoardState,
  enterSudokuDigit,
  isSudokuBoardFilled,
  isSudokuBoardValidComplete,
  moveSudokuSelection,
  resetSudokuBoard,
  selectSudokuCell,
  undoSudokuMove,
} from "./sudoku-board";

const SIZE_4_GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];
const SIZE_4_SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

function createSize4State() {
  return createSudokuBoardState({
    challengeToken: "token-1",
    size: 4,
    givens: SIZE_4_GIVENS,
  });
}

describe("createSudokuBoardState", () => {
  it("initializes grid copy and selects the first editable cell", () => {
    const state = createSize4State();

    expect(state.grid).toEqual(SIZE_4_GIVENS);
    expect(state.grid).not.toBe(SIZE_4_GIVENS);
    expect(state.selectedIndex).toBe(1);
    expect(state.conflicts).toEqual([]);
    expect(state.history).toEqual([]);
    expect(countSudokuRemainingCells(state)).toBe(8);
  });

  it("handles already-complete givens with null initial selection", () => {
    const state = createSudokuBoardState({
      challengeToken: "token-2",
      size: 4,
      givens: SIZE_4_SOLUTION,
    });

    expect(state.selectedIndex).toBeNull();
    expect(countSudokuRemainingCells(state)).toBe(0);
    expect(isSudokuBoardFilled(state)).toBe(true);
    expect(isSudokuBoardValidComplete(state)).toBe(true);
  });

  it("rejects mismatched givens length or out-of-range values", () => {
    expect(() =>
      createSudokuBoardState({ challengeToken: "token-1", size: 4, givens: [1, 2, 3] }),
    ).toThrow(RangeError);
    expect(() =>
      createSudokuBoardState({
        challengeToken: "token-1",
        size: 4,
        givens: [5, ...SIZE_4_GIVENS.slice(1)],
      }),
    ).toThrow(RangeError);
  });
});

describe("cell selection and logical movement", () => {
  it("moves across the grid logically and clamps at borders", () => {
    let state = selectSudokuCell(createSize4State(), 0);

    state = moveSudokuSelection(state, "up");
    expect(state.selectedIndex).toBe(0);

    state = moveSudokuSelection(state, "start");
    expect(state.selectedIndex).toBe(0);

    state = moveSudokuSelection(state, "end");
    expect(state.selectedIndex).toBe(1);

    state = moveSudokuSelection(state, "down");
    expect(state.selectedIndex).toBe(5);

    state = selectSudokuCell(state, 15);
    expect(moveSudokuSelection(state, "down").selectedIndex).toBe(15);
    expect(moveSudokuSelection(state, "end").selectedIndex).toBe(15);
  });

  it("ignores out-of-bounds cell indices", () => {
    const state = createSize4State();
    expect(selectSudokuCell(state, -1)).toBe(state);
    expect(selectSudokuCell(state, 16)).toBe(state);
  });
});

describe("editing, conflicts, undo, and reset", () => {
  it("never edits fixed given cells", () => {
    const state = selectSudokuCell(createSize4State(), 0); // cell 0 is given (1)
    expect(enterSudokuDigit(state, 4)).toBe(state);
    expect(clearSudokuCell(state)).toBe(state);
  });

  it("highlights live row/column/region conflicts and clears them when fixed", () => {
    let state = createSize4State(); // selectedIndex = 1
    state = enterSudokuDigit(state, 1); // conflicts with row-0 given 1 at index 0

    expect(state.grid[1]).toBe(1);
    expect(state.conflicts).toEqual([0, 1]);

    state = enterSudokuDigit(state, 2); // resolves conflict
    expect(state.conflicts).toEqual([]);
  });

  it("ignores invalid digits and unchanged writes", () => {
    const state = createSize4State();
    expect(enterSudokuDigit(state, 5)).toBe(state);
    expect(enterSudokuDigit(state, -1)).toBe(state);
    expect(clearSudokuCell(state)).toBe(state); // already 0
  });

  it("supports multi-step undo and board reset", () => {
    let state = createSize4State();
    state = enterSudokuDigit(state, 2); // index 1 -> 2
    state = selectSudokuCell(state, 3);
    state = enterSudokuDigit(state, 4); // index 3 -> 4

    expect(state.history).toHaveLength(2);

    state = undoSudokuMove(state);
    expect(state.grid[3]).toBe(0);
    expect(state.selectedIndex).toBe(3);
    expect(state.history).toHaveLength(1);

    state = resetSudokuBoard(state);
    expect(state.grid).toEqual(SIZE_4_GIVENS);
    expect(state.history).toEqual([]);
    expect(state.selectedIndex).toBe(1);
    expect(resetSudokuBoard(state)).toBe(state);
  });
});

describe("completion validation", () => {
  it("accepts a complete rule-valid fill matching givens and rejects conflicts", () => {
    let state = createSize4State();
    for (let index = 0; index < SIZE_4_SOLUTION.length; index += 1) {
      if (SIZE_4_GIVENS[index] === 0) {
        state = selectSudokuCell(state, index);
        state = enterSudokuDigit(state, SIZE_4_SOLUTION[index]!);
      }
    }

    expect(isSudokuBoardFilled(state)).toBe(true);
    expect(isSudokuBoardValidComplete(state)).toBe(true);
    expect(countSudokuRemainingCells(state)).toBe(0);

    // Introduce a duplicate on cell 1 while keeping the board filled.
    state = selectSudokuCell(state, 1);
    state = enterSudokuDigit(state, 3);
    expect(isSudokuBoardFilled(state)).toBe(true);
    expect(isSudokuBoardValidComplete(state)).toBe(false);
    expect(state.conflicts.length).toBeGreaterThan(0);
  });
});

describe("applyOptimisticSudokuSolve", () => {
  it("detects when solving the 3rd 4×4 unlocks 6×6 and 3rd 6×6 unlocks 9×9", () => {
    const before6 = {
      unlocked: { "4": true, "6": false, "9": false },
      solves: { "4": 2, "6": 0, "9": 0 },
      remainingToNext: 1,
    };
    const unlock6 = applyOptimisticSudokuSolve(before6, 4);
    expect(unlock6.newlyUnlockedSize).toBe(6);
    expect(unlock6.nextUnlocks).toEqual({
      unlocked: { "4": true, "6": true, "9": false },
      solves: { "4": 3, "6": 0, "9": 0 },
      remainingToNext: 3,
    });

    const before9 = {
      unlocked: { "4": true, "6": true, "9": false },
      solves: { "4": 3, "6": 2, "9": 0 },
      remainingToNext: 1,
    };
    const unlock9 = applyOptimisticSudokuSolve(before9, 6);
    expect(unlock9.newlyUnlockedSize).toBe(9);
    expect(unlock9.nextUnlocks).toEqual({
      unlocked: { "4": true, "6": true, "9": true },
      solves: { "4": 3, "6": 3, "9": 0 },
      remainingToNext: null,
    });
  });
});
