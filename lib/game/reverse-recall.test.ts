import { describe, expect, it, vi } from "vitest";

import { reverseRecallFinishSchema } from "../api/game-payloads";
import {
  REVERSE_RECALL_CHALLENGE_MIN_LENGTH,
  REVERSE_RECALL_DIGITS,
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  REVERSE_RECALL_MAX_LEVELS_COMPLETED,
  REVERSE_RECALL_MIN_DISPLAY_MS,
  REVERSE_RECALL_MS_PER_DIGIT,
  REVERSE_RECALL_START_LENGTH,
  appendReverseRecallDigit,
  backspaceReverseRecallDigit,
  canSubmitReverseRecallInput,
  clearReverseRecallInput,
  createReverseRecallSession,
  generateReverseRecallSequence,
  getRemainingReverseRecallDisplayMs,
  getReverseRecallDisplayMs,
  hideReverseRecallSequence,
  isReverseRecallDigit,
  isReverseRecallDisplayElapsed,
  isReverseRecallMatch,
  submitReverseRecallInput,
  summarizeReverseRecallSession,
  toReverseRecallFinishPayload,
  type ReverseRecallDigit,
  type ReverseRecallGameState,
} from "./reverse-recall";
import type { RandomSource } from "./shuffle";

const ALMOST_ONE = 1 - Number.EPSILON;

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(1_664_525, state) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function enterDigits(
  state: ReverseRecallGameState,
  digits: readonly ReverseRecallDigit[],
): ReverseRecallGameState {
  return digits.reduce(
    (nextState, digit) => appendReverseRecallDigit(nextState, digit),
    state,
  );
}

function solveCurrentRound(
  state: ReverseRecallGameState,
  random: RandomSource,
): ReverseRecallGameState {
  const inputPhase = hideReverseRecallSequence(state);
  const reversed = [...inputPhase.sequence].reverse();
  return submitReverseRecallInput(enterDigits(inputPhase, reversed), random);
}

function failCurrentRound(
  state: ReverseRecallGameState,
  random: RandomSource,
): ReverseRecallGameState {
  const inputPhase = hideReverseRecallSequence(state);
  // Flip the first reversed digit to guarantee a mismatch for any sequence.
  const reversed = [...inputPhase.sequence].reverse();
  reversed[0] = ((reversed[0]! + 1) % 10) as ReverseRecallDigit;
  return submitReverseRecallInput(enterDigits(inputPhase, reversed), random);
}

describe("reverse recall constants and display/hide timing model", () => {
  it("pins start length, cap, lives, digit pool, and timing constants", () => {
    expect(REVERSE_RECALL_DIGITS).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(REVERSE_RECALL_START_LENGTH).toBe(3);
    expect(REVERSE_RECALL_MAX_LENGTH).toBe(9);
    expect(REVERSE_RECALL_LIVES).toBe(3);
    expect(REVERSE_RECALL_MS_PER_DIGIT).toBe(600);
    expect(REVERSE_RECALL_MIN_DISPLAY_MS).toBe(1_500);
    expect(REVERSE_RECALL_MAX_LEVELS_COMPLETED).toBe(6);
    expect(REVERSE_RECALL_CHALLENGE_MIN_LENGTH).toBe(5);
  });

  it.each([
    [3, 1_800],
    [4, 2_400],
    [5, 3_000],
    [6, 3_600],
    [7, 4_200],
    [8, 4_800],
    [9, 5_400],
  ])("computes %i-digit display duration as %i ms (>= 1.5 s)", (length, expectedMs) => {
    expect(getReverseRecallDisplayMs(length)).toBe(expectedMs);
    expect(getReverseRecallDisplayMs(length)).toBeGreaterThanOrEqual(1_500);
  });

  it("tracks remaining display time and elapsed boundaries cleanly", () => {
    expect(getRemainingReverseRecallDisplayMs(0, 3)).toBe(1_800);
    expect(getRemainingReverseRecallDisplayMs(1_200, 3)).toBe(600);
    expect(getRemainingReverseRecallDisplayMs(1_800, 3)).toBe(0);
    expect(getRemainingReverseRecallDisplayMs(2_500, 3)).toBe(0);

    expect(isReverseRecallDisplayElapsed(1_799, 3)).toBe(false);
    expect(isReverseRecallDisplayElapsed(1_800, 3)).toBe(true);
    expect(isReverseRecallDisplayElapsed(2_000, 3)).toBe(true);
    expect(isReverseRecallDisplayElapsed(5_399, 9)).toBe(false);
    expect(isReverseRecallDisplayElapsed(5_400, 9)).toBe(true);
  });

  it("rejects invalid lengths and elapsed times", () => {
    expect(() => getReverseRecallDisplayMs(2)).toThrow(RangeError);
    expect(() => getReverseRecallDisplayMs(10)).toThrow(RangeError);
    expect(() => getRemainingReverseRecallDisplayMs(-1, 3)).toThrow(RangeError);
    expect(() => getRemainingReverseRecallDisplayMs(Number.NaN, 3)).toThrow(RangeError);
    expect(() => isReverseRecallDisplayElapsed(Number.POSITIVE_INFINITY, 3)).toThrow(
      RangeError,
    );
  });

  it("transitions from display to input via hideReverseRecallSequence", () => {
    const display = createReverseRecallSession(createSeededRandom(12));
    expect(display.phase).toBe("display");

    const input = hideReverseRecallSequence(display);
    expect(input.phase).toBe("input");
    expect(hideReverseRecallSequence(input)).toBe(input);
  });
});

describe("reverse recall digit sequence generation", () => {
  it("generates deterministic sequences for lengths 3–9 with no adjacent duplicates", () => {
    for (let length = 3; length <= 9; length += 1) {
      for (let seed = 1; seed <= 20; seed += 1) {
        const first = generateReverseRecallSequence(length, createSeededRandom(seed));
        const second = generateReverseRecallSequence(length, createSeededRandom(seed));

        expect(first).toEqual(second);
        expect(first).toHaveLength(length);

        for (let index = 0; index < first.length; index += 1) {
          expect(isReverseRecallDigit(first[index]!)).toBe(true);
          if (index > 0) {
            expect(first[index]).not.toBe(first[index - 1]);
          }
        }
      }
    }
  });

  it.each([
    ["zero", () => 0],
    ["half", () => 0.5],
    ["almost-one", () => ALMOST_ONE],
  ])("separates adjacent digits even under degenerate %s RNG", (_, random) => {
    const seq = generateReverseRecallSequence(9, random);
    expect(seq).toHaveLength(9);
    for (let index = 1; index < seq.length; index += 1) {
      expect(seq[index]).not.toBe(seq[index - 1]);
    }
  });

  it("rejects out-of-range lengths and out-of-contract RNG values", () => {
    for (const badLength of [0, 2, 10, 3.5, Number.NaN]) {
      expect(() =>
        generateReverseRecallSequence(badLength, createSeededRandom(1)),
      ).toThrow(RangeError);
    }

    for (const badRandom of [
      -Number.EPSILON,
      -1,
      1,
      1.01,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ]) {
      expect(() => generateReverseRecallSequence(3, () => badRandom)).toThrow(
        /finite number in \[0, 1\)/,
      );
    }
  });
});

describe("reverse input check and keypad buffer", () => {
  it("checks exact reverse order without mutating inputs", () => {
    const seq = [1, 4, 7] as const;
    const rev = [7, 4, 1] as const;

    expect(isReverseRecallMatch(seq, rev)).toBe(true);
    expect(isReverseRecallMatch(seq, [1, 4, 7])).toBe(false);
    expect(isReverseRecallMatch(seq, [7, 4])).toBe(false);
    expect(isReverseRecallMatch(seq, [7, 4, 1, 0])).toBe(false);
    expect(isReverseRecallMatch([], [])).toBe(false);
    expect(isReverseRecallMatch(seq, [7, 4, 10 as ReverseRecallDigit])).toBe(false);
    expect(seq).toEqual([1, 4, 7]);
    expect(rev).toEqual([7, 4, 1]);
  });

  it("supports append, capacity limit, backspace, and clear only in input phase", () => {
    const display = createReverseRecallSession(createSeededRandom(4));
    expect(appendReverseRecallDigit(display, 5)).toBe(display);
    expect(backspaceReverseRecallDigit(display)).toBe(display);
    expect(clearReverseRecallInput(display)).toBe(display);

    const input = hideReverseRecallSequence(display);
    const snapshot = { ...input, input: [...input.input] };

    const one = appendReverseRecallDigit(input, 2);
    expect(input).toEqual(snapshot);
    expect(one.input).toEqual([2]);

    const two = appendReverseRecallDigit(one, 8);
    const three = appendReverseRecallDigit(two, 4);
    expect(three.input).toEqual([2, 8, 4]);
    expect(canSubmitReverseRecallInput(three)).toBe(true);

    // Extra digits past sequence length are ignored.
    expect(appendReverseRecallDigit(three, 9)).toBe(three);

    const popped = backspaceReverseRecallDigit(three);
    expect(popped.input).toEqual([2, 8]);
    expect(canSubmitReverseRecallInput(popped)).toBe(false);

    const cleared = clearReverseRecallInput(popped);
    expect(cleared.input).toEqual([]);
    expect(backspaceReverseRecallDigit(cleared)).toBe(cleared);
    expect(clearReverseRecallInput(cleared)).toBe(cleared);
  });

  it("rejects non-digit keypad entries with RangeError", () => {
    const state = hideReverseRecallSequence(
      createReverseRecallSession(createSeededRandom(4)),
    );

    for (const badDigit of [-1, 10, 1.5, Number.NaN]) {
      expect(() => appendReverseRecallDigit(state, badDigit)).toThrow(RangeError);
    }
  });
});

describe("length progression, 3 lives, cap 9, and finish payload", () => {
  it("starts at length 3 with 3 lives and grows +1 per success up to cap 9", () => {
    const random = createSeededRandom(2026);
    let state = createReverseRecallSession(random);

    expect(state).toMatchObject({
      status: "playing",
      phase: "display",
      length: 3,
      lives: 3,
      levelsCompleted: 0,
      attempts: 0,
      displayDurationMs: 1_800,
      lastRound: null,
    });
    expect(toReverseRecallFinishPayload(state)).toBeNull();

    for (let expectedNextLength = 4; expectedNextLength <= 9; expectedNextLength += 1) {
      state = solveCurrentRound(state, random);
      expect(state.status).toBe("playing");
      expect(state.phase).toBe("display");
      expect(state.length).toBe(expectedNextLength);
      expect(state.levelsCompleted).toBe(expectedNextLength - 3);
      expect(state.lives).toBe(3);
      expect(state.displayDurationMs).toBe(expectedNextLength * 600);
      expect(state.lastRound?.correct).toBe(true);
    }

    // Solving length 9 repeats length 9 with a fresh sequence and keeps levelsCompleted = 6.
    const sequenceBeforeCapSolve = state.sequence;
    state = solveCurrentRound(state, random);
    expect(state.status).toBe("playing");
    expect(state.phase).toBe("display");
    expect(state.length).toBe(9);
    expect(state.levelsCompleted).toBe(6);
    expect(state.attempts).toBe(7);
    expect(state.sequence).toHaveLength(9);
    expect(state.sequence).not.toBe(sequenceBeforeCapSolve);
    expect(summarizeReverseRecallSession(state)).toMatchObject({
      currentLength: 9,
      levelsCompleted: 6,
      bestLength: 9,
      qualifiesForDailyChallenge: true,
      canRecordResult: false,
    });
  });

  it("loses 1 life and repeats the same length with a new sequence on wrong answers", () => {
    const random = createSeededRandom(77);
    let state = createReverseRecallSession(random);
    state = solveCurrentRound(state, random); // now at length 4, lives 3

    const firstLength4Seq = state.sequence;
    state = failCurrentRound(state, random);
    expect(state.status).toBe("playing");
    expect(state.phase).toBe("display");
    expect(state.length).toBe(4);
    expect(state.lives).toBe(2);
    expect(state.levelsCompleted).toBe(1);
    expect(state.lastRound?.correct).toBe(false);
    expect(state.sequence).toHaveLength(4);
    expect(state.sequence).not.toBe(firstLength4Seq);

    state = failCurrentRound(state, random);
    expect(state.lives).toBe(1);
    expect(state.length).toBe(4);
    expect(state.status).toBe("playing");

    // Third mistake ends the session without drawing another sequence.
    const finalRandom = vi.fn(() => 0.5);
    state = failCurrentRound(state, finalRandom);
    expect(finalRandom).not.toHaveBeenCalled();
    expect(state).toMatchObject({
      status: "game_over",
      phase: "finished",
      length: 4,
      lives: 0,
      levelsCompleted: 1,
      attempts: 4,
      sequence: [],
      input: [],
      displayDurationMs: 0,
    });
    expect(state.lastRound?.correct).toBe(false);

    const payload = toReverseRecallFinishPayload(state);
    expect(payload).toEqual({ levels_completed: 1, best_length: 4 });
    expect(reverseRecallFinishSchema.parse(payload)).toEqual(payload);
  });

  it("records a zero-success session cleanly and checks the length-5 daily challenge", () => {
    const random = createSeededRandom(3);
    let zeroSuccess = createReverseRecallSession(random);
    zeroSuccess = failCurrentRound(zeroSuccess, random);
    zeroSuccess = failCurrentRound(zeroSuccess, random);
    zeroSuccess = failCurrentRound(zeroSuccess, random);

    expect(summarizeReverseRecallSession(zeroSuccess)).toEqual({
      status: "game_over",
      phase: "finished",
      currentLength: 3,
      levelsCompleted: 0,
      bestLength: 3,
      livesRemaining: 0,
      attempts: 3,
      qualifiesForDailyChallenge: false,
      canRecordResult: true,
    });
    expect(
      reverseRecallFinishSchema.parse(toReverseRecallFinishPayload(zeroSuccess)),
    ).toEqual({ levels_completed: 0, best_length: 3 });

    // Reaching length 5 (2 successes) qualifies for Wednesday's daily challenge.
    let reachedFive = createReverseRecallSession(random);
    reachedFive = solveCurrentRound(reachedFive, random); // 4
    reachedFive = solveCurrentRound(reachedFive, random); // 5
    reachedFive = failCurrentRound(reachedFive, random);
    reachedFive = failCurrentRound(reachedFive, random);
    reachedFive = failCurrentRound(reachedFive, random);

    expect(summarizeReverseRecallSession(reachedFive)).toMatchObject({
      levelsCompleted: 2,
      bestLength: 5,
      qualifiesForDailyChallenge: true,
      canRecordResult: true,
    });
    expect(
      reverseRecallFinishSchema.parse(toReverseRecallFinishPayload(reachedFive)),
    ).toEqual({ levels_completed: 2, best_length: 5 });
  });

  it("ignores incomplete submissions, display-phase submissions, and post-game-over actions", () => {
    const random = vi.fn(() => 0.25);
    const display = createReverseRecallSession(random);
    const callsAfterCreate = random.mock.calls.length;
    expect(callsAfterCreate).toBe(3);

    // Display phase submission is ignored without consuming RNG.
    expect(submitReverseRecallInput(display, random)).toBe(display);
    expect(random).toHaveBeenCalledTimes(callsAfterCreate);

    // Partial input submission is ignored without consuming RNG.
    const partial = appendReverseRecallDigit(hideReverseRecallSequence(display), 1);
    expect(submitReverseRecallInput(partial, random)).toBe(partial);
    expect(random).toHaveBeenCalledTimes(callsAfterCreate);

    // Play to game over, then verify every action is a pure no-op.
    let state = display;
    state = failCurrentRound(state, random);
    state = failCurrentRound(state, random);
    state = failCurrentRound(state, random);
    const callsAtGameOver = random.mock.calls.length;

    expect(state.status).toBe("game_over");
    expect(hideReverseRecallSequence(state)).toBe(state);
    expect(appendReverseRecallDigit(state, 5)).toBe(state);
    expect(backspaceReverseRecallDigit(state)).toBe(state);
    expect(clearReverseRecallInput(state)).toBe(state);
    expect(submitReverseRecallInput(state, random)).toBe(state);
    expect(random).toHaveBeenCalledTimes(callsAtGameOver);
  });

  it("uses Math.random by default when no random source is injected", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0);
    const session = createReverseRecallSession();

    expect(session.sequence).toEqual([0, 1, 0]);
    expect(spy).toHaveBeenCalledTimes(3);
    spy.mockRestore();
  });
});
