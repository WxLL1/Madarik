import {
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  REVERSE_RECALL_MIN_DISPLAY_MS,
  REVERSE_RECALL_MS_PER_DIGIT,
  REVERSE_RECALL_START_LENGTH,
  nextReverseRecallLength,
  reverseRecallDisplayMs,
} from "../progression/adaptive";
import type { RandomSource } from "./shuffle";

export {
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  REVERSE_RECALL_MIN_DISPLAY_MS,
  REVERSE_RECALL_MS_PER_DIGIT,
  REVERSE_RECALL_START_LENGTH,
};

/** Numeric keypad digits (0–9, PRD §5.15). */
export const REVERSE_RECALL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export type ReverseRecallDigit = (typeof REVERSE_RECALL_DIGITS)[number];

/** Maximum levels completed (start length 3 + 6 progressions = cap length 9). */
export const REVERSE_RECALL_MAX_LEVELS_COMPLETED =
  REVERSE_RECALL_MAX_LENGTH - REVERSE_RECALL_START_LENGTH;

/** Wednesday daily challenge target length (PRD §5.9). */
export const REVERSE_RECALL_CHALLENGE_MIN_LENGTH = 5;

export type ReverseRecallStatus = "playing" | "game_over";
export type ReverseRecallPhase = "display" | "input" | "finished";

export interface ReverseRecallRoundFeedback {
  readonly sequence: readonly ReverseRecallDigit[];
  readonly input: readonly ReverseRecallDigit[];
  readonly correct: boolean;
}

export interface ReverseRecallGameState {
  readonly status: ReverseRecallStatus;
  readonly phase: ReverseRecallPhase;
  readonly length: number;
  readonly lives: number;
  readonly levelsCompleted: number;
  readonly attempts: number;
  readonly sequence: readonly ReverseRecallDigit[];
  readonly input: readonly ReverseRecallDigit[];
  readonly displayDurationMs: number;
  readonly lastRound: ReverseRecallRoundFeedback | null;
}

export interface ReverseRecallSessionSummary {
  readonly status: ReverseRecallStatus;
  readonly phase: ReverseRecallPhase;
  readonly currentLength: number;
  readonly levelsCompleted: number;
  readonly bestLength: number;
  readonly livesRemaining: number;
  readonly attempts: number;
  readonly qualifiesForDailyChallenge: boolean;
  readonly canRecordResult: boolean;
}

/** Matches `reverseRecallFinishSchema` in `lib/api/game-payloads.ts`. */
export interface ReverseRecallFinishPayload {
  readonly levels_completed: number;
  readonly best_length: number;
}

/** True when `value` is an integer keypad digit between 0 and 9. */
export function isReverseRecallDigit(value: number): value is ReverseRecallDigit {
  return Number.isInteger(value) && value >= 0 && value <= 9;
}

function assertReverseRecallDigit(value: number): ReverseRecallDigit {
  if (!isReverseRecallDigit(value)) {
    throw new RangeError(`Reverse recall digit must be an integer 0–9 (got ${value}).`);
  }
  return value;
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

function assertElapsedMs(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new RangeError("Elapsed milliseconds must be a finite non-negative number.");
  }
  return elapsedMs;
}

function pickRandomIndex(length: number, random: RandomSource): number {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Random source must return a finite number in [0, 1).");
  }
  return Math.floor(value * length);
}

/** Display window duration in milliseconds (600 ms/digit, minimum 1.5 s). */
export function getReverseRecallDisplayMs(length: number): number {
  return reverseRecallDisplayMs(length);
}

/** Remaining display window in milliseconds given `elapsedMs` since reveal. */
export function getRemainingReverseRecallDisplayMs(
  elapsedMs: number,
  length: number,
): number {
  const validElapsed = assertElapsedMs(elapsedMs);
  return Math.max(0, getReverseRecallDisplayMs(length) - validElapsed);
}

/** True once the display window has finished and the sequence should hide. */
export function isReverseRecallDisplayElapsed(
  elapsedMs: number,
  length: number,
): boolean {
  return getRemainingReverseRecallDisplayMs(elapsedMs, length) === 0;
}

/**
 * Generates a digit sequence of `length` (3–9) using `0–9` with no adjacent
 * identical digits so consecutive flashes remain visually separable.
 */
export function generateReverseRecallSequence(
  length: number,
  random: RandomSource = Math.random,
): ReverseRecallDigit[] {
  const validLength = assertSequenceLength(length);
  const sequence: ReverseRecallDigit[] = [];

  for (let index = 0; index < validLength; index += 1) {
    const previous = index > 0 ? sequence[index - 1] : null;
    const candidates =
      previous === null
        ? REVERSE_RECALL_DIGITS
        : REVERSE_RECALL_DIGITS.filter((digit) => digit !== previous);
    sequence.push(candidates[pickRandomIndex(candidates.length, random)]!);
  }

  return sequence;
}

/** Starts a new Reverse Sequence Recall session at length 3 with 3 lives. */
export function createReverseRecallSession(
  random: RandomSource = Math.random,
): ReverseRecallGameState {
  const length = REVERSE_RECALL_START_LENGTH;
  const sequence = generateReverseRecallSequence(length, random);

  return {
    status: "playing",
    phase: "display",
    length,
    lives: REVERSE_RECALL_LIVES,
    levelsCompleted: 0,
    attempts: 0,
    sequence,
    input: [],
    displayDurationMs: getReverseRecallDisplayMs(length),
    lastRound: null,
  };
}

/** Transitions from `"display"` to `"input"` once the reveal window expires. */
export function hideReverseRecallSequence(
  state: ReverseRecallGameState,
): ReverseRecallGameState {
  if (state.status !== "playing" || state.phase !== "display") {
    return state;
  }

  return {
    ...state,
    phase: "input",
  };
}

/** True when `input` equals `sequence` in exact reverse order. */
export function isReverseRecallMatch(
  sequence: readonly ReverseRecallDigit[],
  input: readonly ReverseRecallDigit[],
): boolean {
  if (sequence.length === 0 || sequence.length !== input.length) {
    return false;
  }

  for (let index = 0; index < sequence.length; index += 1) {
    const expected = sequence[sequence.length - 1 - index]!;
    const actual = input[index]!;
    if (!isReverseRecallDigit(expected) || !isReverseRecallDigit(actual)) {
      return false;
    }
    if (actual !== expected) {
      return false;
    }
  }

  return true;
}

/** Appends a keypad digit (`0–9`) while in `"input"` phase below capacity. */
export function appendReverseRecallDigit(
  state: ReverseRecallGameState,
  digit: number,
): ReverseRecallGameState {
  const validDigit = assertReverseRecallDigit(digit);

  if (
    state.status !== "playing" ||
    state.phase !== "input" ||
    state.input.length >= state.sequence.length
  ) {
    return state;
  }

  return {
    ...state,
    input: [...state.input, validDigit],
  };
}

/** Removes the last entered digit during `"input"` phase. */
export function backspaceReverseRecallDigit(
  state: ReverseRecallGameState,
): ReverseRecallGameState {
  if (
    state.status !== "playing" ||
    state.phase !== "input" ||
    state.input.length === 0
  ) {
    return state;
  }

  return {
    ...state,
    input: state.input.slice(0, -1),
  };
}

/** Clears all entered digits during `"input"` phase. */
export function clearReverseRecallInput(
  state: ReverseRecallGameState,
): ReverseRecallGameState {
  if (
    state.status !== "playing" ||
    state.phase !== "input" ||
    state.input.length === 0
  ) {
    return state;
  }

  return {
    ...state,
    input: [],
  };
}

/** True when the player has entered all digits and can submit the round. */
export function canSubmitReverseRecallInput(state: ReverseRecallGameState): boolean {
  return (
    state.status === "playing" &&
    state.phase === "input" &&
    state.input.length === state.sequence.length
  );
}

/**
 * Submits the buffered reverse sequence. A correct reversal advances length (+1
 * up to cap 9) and shows a new sequence; a mistake costs 1 life and repeats the
 * same length with a new sequence until 0 lives ends the session.
 */
export function submitReverseRecallInput(
  state: ReverseRecallGameState,
  random: RandomSource = Math.random,
): ReverseRecallGameState {
  if (!canSubmitReverseRecallInput(state)) {
    return state;
  }

  const correct = isReverseRecallMatch(state.sequence, state.input);
  const lastRound: ReverseRecallRoundFeedback = {
    sequence: state.sequence,
    input: state.input,
    correct,
  };
  const attempts = state.attempts + 1;

  if (correct) {
    const levelsCompleted = Math.min(
      REVERSE_RECALL_MAX_LEVELS_COMPLETED,
      state.levelsCompleted + 1,
    );
    const nextLength = nextReverseRecallLength(state.length, true);
    const sequence = generateReverseRecallSequence(nextLength, random);

    return {
      status: "playing",
      phase: "display",
      length: nextLength,
      lives: state.lives,
      levelsCompleted,
      attempts,
      sequence,
      input: [],
      displayDurationMs: getReverseRecallDisplayMs(nextLength),
      lastRound,
    };
  }

  const lives = Math.max(0, state.lives - 1);
  if (lives === 0) {
    return {
      status: "game_over",
      phase: "finished",
      length: state.length,
      lives: 0,
      levelsCompleted: state.levelsCompleted,
      attempts,
      sequence: [],
      input: [],
      displayDurationMs: 0,
      lastRound,
    };
  }

  const nextLength = nextReverseRecallLength(state.length, false);
  const sequence = generateReverseRecallSequence(nextLength, random);

  return {
    status: "playing",
    phase: "display",
    length: nextLength,
    lives,
    levelsCompleted: state.levelsCompleted,
    attempts,
    sequence,
    input: [],
    displayDurationMs: getReverseRecallDisplayMs(nextLength),
    lastRound,
  };
}

/** Returns a summary of the current or finished session. */
export function summarizeReverseRecallSession(
  state: ReverseRecallGameState,
): ReverseRecallSessionSummary {
  const bestLength = state.levelsCompleted + REVERSE_RECALL_START_LENGTH;

  return {
    status: state.status,
    phase: state.phase,
    currentLength: state.length,
    levelsCompleted: state.levelsCompleted,
    bestLength,
    livesRemaining: state.lives,
    attempts: state.attempts,
    qualifiesForDailyChallenge: bestLength >= REVERSE_RECALL_CHALLENGE_MIN_LENGTH,
    canRecordResult: state.status === "game_over",
  };
}

/**
 * Formats a finished session for `POST /api/games/reverse-recall/finish`, or
 * returns `null` while the session is still active.
 */
export function toReverseRecallFinishPayload(
  state: ReverseRecallGameState,
): ReverseRecallFinishPayload | null {
  if (state.status !== "game_over") {
    return null;
  }

  return {
    levels_completed: state.levelsCompleted,
    best_length: state.levelsCompleted + REVERSE_RECALL_START_LENGTH,
  };
}
