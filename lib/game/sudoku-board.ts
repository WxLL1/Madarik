import {
  SUDOKU_UNITS,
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

/** One reversible cell edit (digit or pencil-mark notes) on the Sudoku board. */
export interface SudokuMove {
  readonly index: number;
  readonly previousValue: number;
  readonly previousNotes: readonly number[];
  readonly clearedPeerNotes?: ReadonlyArray<{
    readonly index: number;
    readonly digit: number;
  }>;
}

/** Logical grid movement independent of visual RTL/LTR direction. */
export type SudokuDirection = "up" | "down" | "start" | "end";

export interface SudokuBoardState {
  readonly challengeToken: string;
  readonly size: SudokuSize;
  readonly givens: readonly number[];
  readonly grid: readonly number[];
  readonly notes: readonly (readonly number[])[];
  readonly notesMode: boolean;
  readonly selectedIndex: number | null;
  readonly conflicts: readonly number[];
  readonly history: readonly SudokuMove[];
}

/** Pencil marks / candidate notes are enabled on 6×6 and 9×9 grids. */
export function supportsSudokuNotes(size: SudokuSize): boolean {
  return size >= 6;
}

function emptyNotesGrid(length: number): readonly (readonly number[])[] {
  return Array.from({ length }, () => []);
}

function findPeerIndices(size: SudokuSize, index: number): readonly number[] {
  const peers = new Set<number>();
  for (const unit of SUDOKU_UNITS[size]) {
    if (unit.includes(index)) {
      for (const cell of unit) {
        if (cell !== index) {
          peers.add(cell);
        }
      }
    }
  }
  return [...peers];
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
    notes: emptyNotesGrid(expectedLength),
    notesMode: false,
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

/** Toggles pencil-mark candidate notes mode (6×6 and 9×9 only). */
export function setSudokuNotesMode(
  state: SudokuBoardState,
  enabled: boolean,
): SudokuBoardState {
  if (!supportsSudokuNotes(state.size)) {
    return state;
  }
  if (state.notesMode === enabled) {
    return state;
  }
  return { ...state, notesMode: enabled };
}

export function toggleSudokuNotesMode(state: SudokuBoardState): SudokuBoardState {
  return setSudokuNotesMode(state, !state.notesMode);
}

/**
 * Toggles a pencil-mark candidate digit (1..size) on the selected empty
 * editable cell (6×6 and 9×9 only). Recorded in move history for undo.
 */
export function toggleSudokuNote(
  state: SudokuBoardState,
  digit: number,
): SudokuBoardState {
  if (!supportsSudokuNotes(state.size)) {
    return state;
  }
  if (state.selectedIndex === null) {
    return state;
  }
  if (!isCellEditable(state.givens, state.selectedIndex)) {
    return state;
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > state.size) {
    return state;
  }
  if ((state.grid[state.selectedIndex] ?? 0) !== 0) {
    return state;
  }

  const index = state.selectedIndex;
  const previousNotes = state.notes[index] ?? [];
  const nextCellNotes = previousNotes.includes(digit)
    ? previousNotes.filter((item) => item !== digit)
    : [...previousNotes, digit].sort((a, b) => a - b);

  const nextNotes = [...state.notes];
  nextNotes[index] = nextCellNotes;

  return {
    ...state,
    notes: nextNotes,
    history: [...state.history, { index, previousValue: 0, previousNotes }],
  };
}

/**
 * Writes a digit (1..size, or 0 to erase) into the selected editable cell,
 * ignoring fixed givens, clearing cell notes and matching peer notes on
 * digit placement, and recomputing row/column/region conflicts live.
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

  const index = state.selectedIndex;
  const previousValue = state.grid[index] ?? 0;
  const previousNotes = state.notes[index] ?? [];
  if (previousValue === digit && (digit !== 0 || previousNotes.length === 0)) {
    return state;
  }

  const nextGrid = [...state.grid];
  nextGrid[index] = digit;

  const nextNotes = [...state.notes];
  nextNotes[index] = [];

  const clearedPeerNotes: Array<{ readonly index: number; readonly digit: number }> =
    [];
  if (digit > 0) {
    for (const peerIndex of findPeerIndices(state.size, index)) {
      const peerNotes = nextNotes[peerIndex] ?? [];
      if (peerNotes.includes(digit)) {
        nextNotes[peerIndex] = peerNotes.filter((item) => item !== digit);
        clearedPeerNotes.push({ index: peerIndex, digit });
      }
    }
  }

  return {
    ...state,
    grid: nextGrid,
    notes: nextNotes,
    conflicts: findConflicts(nextGrid, state.size),
    history: [
      ...state.history,
      {
        index,
        previousValue,
        previousNotes,
        ...(clearedPeerNotes.length > 0 ? { clearedPeerNotes } : {}),
      },
    ],
  };
}

/**
 * Applies a keypad/keyboard digit according to the active mode: toggles a
 * pencil-mark note when `notesMode` is active on an empty cell, or writes the
 * digit otherwise.
 */
export function applySudokuKeypadDigit(
  state: SudokuBoardState,
  digit: number,
): SudokuBoardState {
  if (state.notesMode && supportsSudokuNotes(state.size)) {
    return toggleSudokuNote(state, digit);
  }
  return enterSudokuDigit(state, digit);
}

/** Clears the selected editable cell's digit and any pencil-mark notes. */
export function clearSudokuCell(state: SudokuBoardState): SudokuBoardState {
  return enterSudokuDigit(state, 0);
}

/** Reverts the most recent edit (digit or note), restoring focus to that cell. */
export function undoSudokuMove(state: SudokuBoardState): SudokuBoardState {
  if (state.history.length === 0) {
    return state;
  }

  const lastMove = state.history[state.history.length - 1]!;
  const nextGrid = [...state.grid];
  nextGrid[lastMove.index] = lastMove.previousValue;

  const nextNotes = [...state.notes];
  nextNotes[lastMove.index] = [...lastMove.previousNotes];

  if (lastMove.clearedPeerNotes) {
    for (const cleared of lastMove.clearedPeerNotes) {
      const currentPeerNotes = nextNotes[cleared.index] ?? [];
      if (!currentPeerNotes.includes(cleared.digit)) {
        nextNotes[cleared.index] = [...currentPeerNotes, cleared.digit].sort(
          (a, b) => a - b,
        );
      }
    }
  }

  return {
    ...state,
    grid: nextGrid,
    notes: nextNotes,
    selectedIndex: lastMove.index,
    conflicts: findConflicts(nextGrid, state.size),
    history: state.history.slice(0, -1),
  };
}

export function hasSudokuBoardProgress(state: SudokuBoardState): boolean {
  return (
    state.history.length > 0 ||
    state.grid.some((value, index) => value !== state.givens[index]) ||
    state.notes.some((cellNotes) => cellNotes.length > 0)
  );
}

/** Resets every editable cell and pencil-mark note back to the original givens. */
export function resetSudokuBoard(state: SudokuBoardState): SudokuBoardState {
  const isAlreadyPristine = !hasSudokuBoardProgress(state);
  if (isAlreadyPristine) {
    return state;
  }

  const firstEditable = state.givens.findIndex((value) => value === 0);

  return {
    ...state,
    grid: [...state.givens],
    notes: emptyNotesGrid(state.grid.length),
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
