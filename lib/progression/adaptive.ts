// Adaptive-difficulty rules (PRD §5.12, §5.14, §5.15): pure functions only.
// The record_game_result SQL function (P2.2) mirrors these transitions
// server-side; game pages consume them for locked/unlocked presentation.

export const SUDOKU_SIZES = [4, 6, 9] as const;
export type SudokuSize = (typeof SUDOKU_SIZES)[number];

/** PRD §5.12: 6×6 opens after 3 solved 4×4; 9×9 after 3 solved 6×6. */
export const SUDOKU_UNLOCK_SOLVES = 3;

export interface SudokuSolves {
  readonly 4: number;
  readonly 6: number;
  readonly 9: number;
}

export interface SudokuUnlockState {
  readonly unlocked: Readonly<Record<SudokuSize, boolean>>;
  /** Solves still needed to open the next locked size; null when all are open. */
  readonly remainingToNext: number | null;
}

export const NBACK_MIN_LEVEL = 2;
export const NBACK_MAX_LEVEL = 3;
/** Three sessions at ≥ 80% accuracy promote the player to 3-Back (PRD §5.14). */
export const NBACK_PROMOTION_SESSIONS = 3;
export const NBACK_PROMOTION_ACCURACY = 80;

export const REVERSE_RECALL_START_LENGTH = 3;
export const REVERSE_RECALL_MAX_LENGTH = 9;
export const REVERSE_RECALL_LIVES = 3;
/** PRD §5.15: the display window is 600 ms per digit, minimum 1.5 s. */
export const REVERSE_RECALL_MS_PER_DIGIT = 600;
export const REVERSE_RECALL_MIN_DISPLAY_MS = 1_500;

function assertNonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function assertSolveCount(value: number, label: string): number {
  return assertNonNegativeInteger(value, label);
}

/**
 * Resolves the unlocked sudoku sizes from the per-size solve counts in
 * game_progress. 4×4 is always unlocked; each larger size needs
 * SUDOKU_UNLOCK_SOLVES solves of the size below it.
 */
export function resolveSudokuUnlocks(solves: SudokuSolves): SudokuUnlockState {
  const solved4 = assertSolveCount(solves[4], "4×4 solves");
  const solved6 = assertSolveCount(solves[6], "6×6 solves");
  assertSolveCount(solves[9], "9×9 solves");

  const sixUnlocked = solved4 >= SUDOKU_UNLOCK_SOLVES;
  const nineUnlocked = solved6 >= SUDOKU_UNLOCK_SOLVES;

  let remainingToNext: number | null = null;
  if (!sixUnlocked) {
    remainingToNext = SUDOKU_UNLOCK_SOLVES - solved4;
  } else if (!nineUnlocked) {
    remainingToNext = SUDOKU_UNLOCK_SOLVES - solved6;
  }

  return {
    unlocked: { 4: true, 6: sixUnlocked, 9: nineUnlocked },
    remainingToNext,
  };
}

/**
 * Resolves the assigned N-Back level from the cumulative count of sessions
 * with accuracy ≥ NBACK_PROMOTION_ACCURACY at the current level (PRD §5.14
 * pins "three sessions", not "three consecutive sessions"). 3-Back is the
 * ceiling; the player may always play the lower level, which never demotes.
 */
export function resolveNBackLevel(
  currentLevel: number,
  qualifyingSessions: number,
): number {
  if (currentLevel !== NBACK_MIN_LEVEL && currentLevel !== NBACK_MAX_LEVEL) {
    throw new RangeError(
      `N-Back level must be ${NBACK_MIN_LEVEL} or ${NBACK_MAX_LEVEL}.`,
    );
  }
  assertNonNegativeInteger(qualifyingSessions, "Qualifying sessions");

  if (currentLevel === NBACK_MAX_LEVEL) {
    return NBACK_MAX_LEVEL;
  }
  return qualifyingSessions >= NBACK_PROMOTION_SESSIONS
    ? NBACK_MAX_LEVEL
    : NBACK_MIN_LEVEL;
}

function assertSequenceLength(length: number): number {
  if (
    !Number.isSafeInteger(length) ||
    length < REVERSE_RECALL_START_LENGTH ||
    length > REVERSE_RECALL_MAX_LENGTH
  ) {
    throw new RangeError(
      `Sequence length must be between ${REVERSE_RECALL_START_LENGTH} and ${REVERSE_RECALL_MAX_LENGTH}.`,
    );
  }
  return length;
}

/**
 * PRD §5.15: a correct reversal grows the length by one (cap 9); a mistake
 * repeats the same length with a new sequence.
 */
export function nextReverseRecallLength(
  currentLength: number,
  correct: boolean,
): number {
  assertSequenceLength(currentLength);
  return correct
    ? Math.min(REVERSE_RECALL_MAX_LENGTH, currentLength + 1)
    : currentLength;
}

/** The display window for a sequence: 600 ms per digit, minimum 1.5 s. */
export function reverseRecallDisplayMs(length: number): number {
  assertSequenceLength(length);
  return Math.max(REVERSE_RECALL_MIN_DISPLAY_MS, REVERSE_RECALL_MS_PER_DIGIT * length);
}
