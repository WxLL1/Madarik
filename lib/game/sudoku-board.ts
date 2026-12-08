import {
  colOf,
  findConflicts,
  givensMatchSolution,
  isCellEditable,
  isCompleteSolution,
  rowOf,
  type SudokuSize,
} from "@/lib/game/sudoku-core";
import { resolveSudokuUnlocks } from "@/lib/progression/adaptive";
import type { SudokuUnlocksSummary } from "@/lib/api/sudoku";

/** One reversible cell edit on the interactive Sudoku board. */
export interface SudokuMove {
  readonly index: number;
  readonly previousValue: number;
}

/** Logical grid movement independent of visual RTL/LTR direction. */
export type SudokuDirection = "up" | "down" | "start" | "end";

export interface SudokuBoardState {
  readonly challengeToken: string;
  readonly size: SudokuSize;
  readonly givens: readonly number[];
  readonly grid: readonly number[];
  readonly selectedIndex: number | null;
  readonly conflicts: readonly number[];
  readonly history: readonly SudokuMove[];
}

/**
 * Initializes pure board state from a Sudoku puzzle payload. Selects the first
 * editable cell automatically so desktop and mobile input work immediately.
 */
export function createSudokuBoardState(puzzle: {
  readonly challengeToken: string;
  readonly size: SudokuSize;
  readonly givens: readonly number[];
}): SudokuBoardState {
  const expectedLength = puzzle.size * puzzle.size;
  if (puzzle.givens.length !== expectedLength) {
    throw new RangeError(
      `Sudoku givens must hold exactly ${expectedLength} cells for size ${puzzle.size}.`,
    );
  }
  const hasInvalidDigit = puzzle.givens.some(
    (value) => !Number.isInteger(value) || value < 0 || value > puzzle.size,
  );
  if (hasInvalidDigit) {
    throw new RangeError(
      `Sudoku givens must be integers between 0 and ${puzzle.size}.`,
    );
  }

  const firstEditable = puzzle.givens.findIndex((value) => value === 0);

  return {
    challengeToken: puzzle.challengeToken,
    size: puzzle.size,
    givens: [...puzzle.givens],
    grid: [...puzzle.givens],
    selectedIndex: firstEditable === -1 ? null : firstEditable,
    conflicts: findConflicts(puzzle.givens, puzzle.size),
    history: [],
  };
}

/** Selects any in-bounds cell (fixed or editable) for navigation and matching. */
export function selectSudokuCell(
  state: SudokuBoardState,
  index: number,
): SudokuBoardState {
  if (!Number.isInteger(index) || index < 0 || index >= state.grid.length) {
    return state;
  }
  if (state.selectedIndex === index) {
    return state;
  }
  return { ...state, selectedIndex: index };
}

/** Steps the selected index logically across the grid, clamped at board edges. */
export function moveSudokuSelection(
  state: SudokuBoardState,
  direction: SudokuDirection,
): SudokuBoardState {
  if (state.grid.length === 0) {
    return state;
  }
  if (state.selectedIndex === null) {
    return selectSudokuCell(state, 0);
  }

  const index = state.selectedIndex;
  const row = rowOf(index, state.size);
  const col = colOf(index, state.size);

  let nextIndex = index;
  switch (direction) {
    case "up":
      if (row > 0) nextIndex = index - state.size;
      break;
    case "down":
      if (row < state.size - 1) nextIndex = index + state.size;
      break;
    case "start":
      if (col > 0) nextIndex = index - 1;
      break;
    case "end":
      if (col < state.size - 1) nextIndex = index + 1;
      break;
  }

  return selectSudokuCell(state, nextIndex);
}

/**
 * Writes a digit (1..size, or 0 to erase) into the selected editable cell,
 * ignoring fixed givens and recomputing row/column/region conflicts live.
 */
export function enterSudokuDigit(
  state: SudokuBoardState,
  digit: number,
): SudokuBoardState {
  if (state.selectedIndex === null) {
    return state;
  }
  if (!isCellEditable(state.givens, state.selectedIndex)) {
    return state;
  }
  if (!Number.isInteger(digit) || digit < 0 || digit > state.size) {
    return state;
  }

  const previousValue = state.grid[state.selectedIndex] ?? 0;
  if (previousValue === digit) {
    return state;
  }

  const nextGrid = [...state.grid];
  nextGrid[state.selectedIndex] = digit;

  return {
    ...state,
    grid: nextGrid,
    conflicts: findConflicts(nextGrid, state.size),
    history: [...state.history, { index: state.selectedIndex, previousValue }],
  };
}

/** Clears the selected editable cell back to 0. */
export function clearSudokuCell(state: SudokuBoardState): SudokuBoardState {
  return enterSudokuDigit(state, 0);
}

/** Reverts the most recent edit, restoring focus to that cell. */
export function undoSudokuMove(state: SudokuBoardState): SudokuBoardState {
  if (state.history.length === 0) {
    return state;
  }

  const lastMove = state.history[state.history.length - 1]!;
  const nextGrid = [...state.grid];
  nextGrid[lastMove.index] = lastMove.previousValue;

  return {
    ...state,
    grid: nextGrid,
    selectedIndex: lastMove.index,
    conflicts: findConflicts(nextGrid, state.size),
    history: state.history.slice(0, -1),
  };
}

/** Resets every editable cell back to the original givens. */
export function resetSudokuBoard(state: SudokuBoardState): SudokuBoardState {
  const isAlreadyPristine =
    state.history.length === 0 &&
    state.grid.every((value, index) => value === state.givens[index]);
  if (isAlreadyPristine) {
    return state;
  }

  const firstEditable = state.givens.findIndex((value) => value === 0);

  return {
    ...state,
    grid: [...state.givens],
    selectedIndex: firstEditable === -1 ? null : firstEditable,
    conflicts: findConflicts(state.givens, state.size),
    history: [],
  };
}

export function countSudokuRemainingCells(state: SudokuBoardState): number {
  return state.grid.reduce((count, value) => (value === 0 ? count + 1 : count), 0);
}

export function isSudokuBoardFilled(state: SudokuBoardState): boolean {
  return (
    state.grid.length === state.size * state.size &&
    state.grid.every((value) => value >= 1 && value <= state.size)
  );
}

/**
 * Verifies a completed board against all sudoku rules and the puzzle's givens.
 * Because every approved bank puzzle is proven to have a unique solution,
 * passing this predicate is equivalent to matching the stored solution.
 */
export function isSudokuBoardValidComplete(state: SudokuBoardState): boolean {
  return (
    isCompleteSolution(state.grid, state.size) &&
    givensMatchSolution(state.givens, state.grid)
  );
}

/**
 * Computes the updated unlock state right after a signed-in solve lands, so
 * the win screen can immediately reveal newly unlocked sizes before refetch.
 */
export function applyOptimisticSudokuSolve(
  unlocks: SudokuUnlocksSummary,
  solvedSize: SudokuSize,
): {
  readonly nextUnlocks: SudokuUnlocksSummary;
  readonly newlyUnlockedSize: SudokuSize | null;
} {
  const nextSolves = {
    4: unlocks.solves["4"] + (solvedSize === 4 ? 1 : 0),
    6: unlocks.solves["6"] + (solvedSize === 6 ? 1 : 0),
    9: unlocks.solves["9"] + (solvedSize === 9 ? 1 : 0),
  };
  const resolved = resolveSudokuUnlocks(nextSolves);

  let newlyUnlockedSize: SudokuSize | null = null;
  if (!unlocks.unlocked["6"] && resolved.unlocked[6]) {
    newlyUnlockedSize = 6;
  } else if (!unlocks.unlocked["9"] && resolved.unlocked[9]) {
    newlyUnlockedSize = 9;
  }

  return {
    nextUnlocks: {
      unlocked: {
        "4": resolved.unlocked[4],
        "6": resolved.unlocked[6],
        "9": resolved.unlocked[9],
      },
      solves: {
        "4": nextSolves[4],
        "6": nextSolves[6],
        "9": nextSolves[9],
      },
      remainingToNext: resolved.remainingToNext,
    },
    newlyUnlockedSize,
  };
}
