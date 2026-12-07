import { describe, expect, it, vi } from "vitest";

import { nBackFinishSchema } from "../api/game-payloads";
import {
  NBACK_DEFAULT_TARGET_COUNT,
  NBACK_LEVELS,
  NBACK_MIN_LEADERBOARD_DECISIONS,
  NBACK_SESSION_STEPS,
  NBACK_STEP_DURATION_MS,
  NBACK_SYMBOL_NAMES,
  NBACK_SYMBOLS,
  advanceNBackStep,
  calculateNBackAccuracy,
  canRespondToCurrentNBackStep,
  countNBackTargets,
  createNBackSession,
  doesSessionQualifyForPromotion,
  evaluateNBackChoice,
  evaluateNBackPromotion,
  generateNBackSequence,
  getCurrentNBackSymbol,
  isNBackDecisionStep,
  isNBackLevelUnlocked,
  isNBackTargetAt,
  nBackDecisionStepCount,
  resolveUnlockedNBackLevel,
  submitNBackDecision,
  summarizeNBackSession,
  toNBackFinishPayload,
  type NBackLevel,
  type NBackSessionState,
} from "./n-back";
import type { RandomSource } from "./shuffle";

const ALMOST_ONE = 1 - Number.EPSILON;

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(1_664_525, state) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function playSession(
  initialState: NBackSessionState,
  choose: (stepIndex: number, isTarget: boolean) => "match" | "no_match" | "timeout",
): NBackSessionState {
  let state = initialState;

  while (state.status === "playing") {
    if (canRespondToCurrentNBackStep(state)) {
      const target = isNBackTargetAt(state.sequence, state.currentStep, state.level);
      const action = choose(state.currentStep, target);
      if (action !== "timeout") {
        state = submitNBackDecision(state, action);
      }
    }
    state = advanceNBackStep(state);
  }

  return state;
}

describe("N-Back constants and step geometry", () => {
  it("pins levels, 24-step session, 2-second cadence, and target defaults", () => {
    expect(NBACK_LEVELS).toEqual([2, 3]);
    expect(NBACK_SESSION_STEPS).toBe(24);
    expect(NBACK_STEP_DURATION_MS).toBe(2_000);
    expect(NBACK_DEFAULT_TARGET_COUNT).toBe(6);
    expect(NBACK_MIN_LEADERBOARD_DECISIONS).toBe(10);
  });

  it("provides 8 unique Arabic letters with accessible Arabic names", () => {
    expect(NBACK_SYMBOLS).toHaveLength(8);
    expect(new Set(NBACK_SYMBOLS).size).toBe(8);
    for (const symbol of NBACK_SYMBOLS) {
      expect(NBACK_SYMBOL_NAMES[symbol].trim().length).toBeGreaterThan(0);
    }
  });

  it("computes decision step counts and bounds after the N warm-up stimuli", () => {
    expect(nBackDecisionStepCount(2)).toBe(22);
    expect(nBackDecisionStepCount(3)).toBe(21);

    expect(isNBackDecisionStep(0, 2)).toBe(false);
    expect(isNBackDecisionStep(1, 2)).toBe(false);
    expect(isNBackDecisionStep(2, 2)).toBe(true);
    expect(isNBackDecisionStep(23, 2)).toBe(true);
    expect(isNBackDecisionStep(24, 2)).toBe(false);

    expect(isNBackDecisionStep(2, 3)).toBe(false);
    expect(isNBackDecisionStep(3, 3)).toBe(true);
    expect(isNBackDecisionStep(-1, 2)).toBe(false);
    expect(isNBackDecisionStep(2.5, 2)).toBe(false);
  });

  it("rejects invalid levels or step counts", () => {
    expect(() => nBackDecisionStepCount(1 as NBackLevel)).toThrow(RangeError);
    expect(() => nBackDecisionStepCount(4 as NBackLevel)).toThrow(RangeError);
    expect(() => nBackDecisionStepCount(2, 2)).toThrow(RangeError);
    expect(() => nBackDecisionStepCount(3, 3)).toThrow(RangeError);
    expect(() => isNBackDecisionStep(0, 2, 2)).toThrow(RangeError);
  });
});

describe("N-Back seeded sequence generation", () => {
  it("generates a 24-symbol sequence with exact 25% targets (6/24) for 2-Back and 3-Back", () => {
    for (const level of NBACK_LEVELS) {
      for (let seed = 1; seed <= 30; seed += 1) {
        const sequence = generateNBackSequence(level, {
          random: createSeededRandom(seed),
        });

        expect(sequence).toHaveLength(24);
        for (const symbol of sequence) {
          expect(NBACK_SYMBOLS).toContain(symbol);
        }
        expect(countNBackTargets(sequence, level)).toBe(6);
      }
    }
  });

  it("is deterministic for an identical seeded random source", () => {
    const first = generateNBackSequence(2, { random: createSeededRandom(2026) });
    const second = generateNBackSequence(2, { random: createSeededRandom(2026) });
    const different = generateNBackSequence(2, { random: createSeededRandom(2027) });

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first).not.toEqual(different);
  });

  it("supports custom symbols, step counts, zero targets, and maximum targets", () => {
    const customSymbols = ["س", "ع", "م"] as const;

    const zeroTargets = generateNBackSequence(2, {
      stepCount: 8,
      targetCount: 0,
      symbols: customSymbols,
      random: createSeededRandom(99),
    });
    expect(zeroTargets).toHaveLength(8);
    expect(countNBackTargets(zeroTargets, 2)).toBe(0);

    const allTargets = generateNBackSequence(3, {
      stepCount: 8,
      targetCount: 5,
      symbols: customSymbols,
      random: createSeededRandom(99),
    });
    expect(allTargets).toHaveLength(8);
    expect(countNBackTargets(allTargets, 3)).toBe(5);
  });

  it("scales default targets to ~25% when a custom stepCount is given", () => {
    const sequence = generateNBackSequence(2, {
      stepCount: 12,
      random: createSeededRandom(7),
    });

    expect(sequence).toHaveLength(12);
    expect(countNBackTargets(sequence, 2)).toBe(3);
  });

  it.each([
    ["zero", () => 0],
    ["half", () => 0.5],
    ["almost-one", () => ALMOST_ONE],
  ])("terminates with exact target count under degenerate %s RNG", (_, random) => {
    const seq2 = generateNBackSequence(2, { random });
    const seq3 = generateNBackSequence(3, { random });

    expect(seq2).toHaveLength(24);
    expect(seq3).toHaveLength(24);
    expect(countNBackTargets(seq2, 2)).toBe(6);
    expect(countNBackTargets(seq3, 3)).toBe(6);
  });

  it("checks target bounds safely for warm-up and out-of-range indices", () => {
    const sequence = ["أ", "ب", "أ", "ج", "ب"] as const;

    expect(isNBackTargetAt(sequence, -1, 2)).toBe(false);
    expect(isNBackTargetAt(sequence, 0, 2)).toBe(false);
    expect(isNBackTargetAt(sequence, 1, 2)).toBe(false);
    expect(isNBackTargetAt(sequence, 2, 2)).toBe(true);
    expect(isNBackTargetAt(sequence, 3, 2)).toBe(false);
    expect(isNBackTargetAt(sequence, 4, 3)).toBe(true);
    expect(isNBackTargetAt(sequence, 5, 2)).toBe(false);
    expect(isNBackTargetAt(sequence, 2.5, 2)).toBe(false);
  });

  it("rejects invalid target counts, symbol pools, and out-of-contract RNG values", () => {
    expect(() =>
      generateNBackSequence(2, { targetCount: -1, random: createSeededRandom(1) }),
    ).toThrow(RangeError);
    expect(() =>
      generateNBackSequence(2, { targetCount: 23, random: createSeededRandom(1) }),
    ).toThrow(RangeError);
    expect(() =>
      generateNBackSequence(3, { targetCount: 22, random: createSeededRandom(1) }),
    ).toThrow(RangeError);
    expect(() =>
      generateNBackSequence(2, { symbols: ["أ", "أ"], random: createSeededRandom(1) }),
    ).toThrow(RangeError);

    for (const badRandom of [
      -Number.EPSILON,
      -1,
      1,
      1.1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ]) {
      expect(() => generateNBackSequence(2, { random: () => badRandom })).toThrow(
        /finite number in \[0, 1\)/,
      );
    }
  });
});

describe("N-Back per-step state machine", () => {
  it("classifies all four match/no-match outcomes accurately", () => {
    expect(evaluateNBackChoice(true, "match")).toEqual({
      choice: "match",
      isTarget: true,
      isCorrect: true,
      outcome: "hit",
    });
    expect(evaluateNBackChoice(true, "no_match")).toEqual({
      choice: "no_match",
      isTarget: true,
      isCorrect: false,
      outcome: "miss",
    });
    expect(evaluateNBackChoice(false, "match")).toEqual({
      choice: "match",
      isTarget: false,
      isCorrect: false,
      outcome: "false_alarm",
    });
    expect(evaluateNBackChoice(false, "no_match")).toEqual({
      choice: "no_match",
      isTarget: false,
      isCorrect: true,
      outcome: "correct_rejection",
    });
  });

  it("ignores decisions during warm-up steps and enables decisions starting at step N", () => {
    const initial = createNBackSession(3, { random: createSeededRandom(11) });

    expect(initial.status).toBe("playing");
    expect(initial.currentStep).toBe(0);
    expect(getCurrentNBackSymbol(initial)).toBe(initial.sequence[0]);
    expect(canRespondToCurrentNBackStep(initial)).toBe(false);
    expect(submitNBackDecision(initial, "match")).toBe(initial);

    let state = advanceNBackStep(initial); // step 1
    expect(canRespondToCurrentNBackStep(state)).toBe(false);
    expect(submitNBackDecision(state, "no_match")).toBe(state);

    state = advanceNBackStep(state); // step 2
    expect(canRespondToCurrentNBackStep(state)).toBe(false);

    state = advanceNBackStep(state); // step 3 (first 3-Back decision step)
    expect(canRespondToCurrentNBackStep(state)).toBe(true);
    expect(getCurrentNBackSymbol(state)).toBe(initial.sequence[3]);
  });

  it("locks each decision step after one response without mutating prior state", () => {
    let state = createNBackSession(2, { random: createSeededRandom(5) });
    state = advanceNBackStep(advanceNBackStep(state)); // step 2

    const snapshotResponses = [...state.responses];
    const answered = submitNBackDecision(state, "match");

    expect(answered).not.toBe(state);
    expect(state.responses).toEqual(snapshotResponses);
    expect(answered.responses[2]?.choice).toBe("match");
    expect(canRespondToCurrentNBackStep(answered)).toBe(false);

    // Second submission on the same step is ignored.
    expect(submitNBackDecision(answered, "no_match")).toBe(answered);
  });

  it("transitions to finished after step 23 and ignores further actions", () => {
    const session = createNBackSession(2, { random: createSeededRandom(42) });
    const finished = playSession(session, (_, target) =>
      target ? "match" : "no_match",
    );

    expect(finished.status).toBe("finished");
    expect(finished.currentStep).toBe(24);
    expect(getCurrentNBackSymbol(finished)).toBeNull();
    expect(canRespondToCurrentNBackStep(finished)).toBe(false);
    expect(submitNBackDecision(finished, "match")).toBe(finished);
    expect(advanceNBackStep(finished)).toBe(finished);
  });
});

describe("N-Back session accuracy and finish payload", () => {
  it("computes accuracy matching Postgres round(correct * 100 / decisions, 2)", () => {
    expect(calculateNBackAccuracy(0, 0)).toBe(0);
    expect(calculateNBackAccuracy(0, 22)).toBe(0);
    expect(calculateNBackAccuracy(4, 5)).toBe(80);
    expect(calculateNBackAccuracy(1, 3)).toBe(33.33);
    expect(calculateNBackAccuracy(2, 3)).toBe(66.67);
    expect(calculateNBackAccuracy(18, 22)).toBe(81.82);
    expect(calculateNBackAccuracy(16, 21)).toBe(76.19);
    expect(calculateNBackAccuracy(21, 21)).toBe(100);
  });

  it("rejects inconsistent accuracy counters", () => {
    expect(() => calculateNBackAccuracy(-1, 5)).toThrow(RangeError);
    expect(() => calculateNBackAccuracy(6, 5)).toThrow(RangeError);
    expect(() => calculateNBackAccuracy(1.5, 5)).toThrow(RangeError);
    expect(() => calculateNBackAccuracy(1, Number.NaN)).toThrow(RangeError);
  });

  it("summarizes hits, misses, false alarms, rejections, and timeouts cleanly", () => {
    const session = createNBackSession(2, { random: createSeededRandom(77) });
    let answeredSteps = 0;

    // Answer 12 steps: make 1 miss (on a target) and 1 false alarm (on a non-target),
    // leave the remaining 10 steps unanswered (timeouts).
    let madeMiss = false;
    let madeFalseAlarm = false;

    const finished = playSession(session, (_, isTarget) => {
      if (answeredSteps >= 12) {
        return "timeout";
      }
      answeredSteps += 1;

      if (isTarget && !madeMiss) {
        madeMiss = true;
        return "no_match";
      }
      if (!isTarget && !madeFalseAlarm) {
        madeFalseAlarm = true;
        return "match";
      }
      return isTarget ? "match" : "no_match";
    });

    const summary = summarizeNBackSession(finished);

    expect(summary).toMatchObject({
      level: 2,
      totalSteps: 24,
      decisionSteps: 22,
      misses: 1,
      falseAlarms: 1,
      unanswered: 10,
      decisions: 12,
      correct: 10,
      accuracy: 83.33,
      qualifiesForPromotion: true,
      eligibleForLeaderboard: true,
      canRecordResult: true,
    });
    expect(summary.hits + summary.correctRejections).toBe(10);
    expect(
      summary.hits + summary.misses + summary.falseAlarms + summary.correctRejections,
    ).toBe(summary.decisions);

    const payload = toNBackFinishPayload(finished);
    expect(payload).toEqual({ level: 2, correct: 10, decisions: 12 });
    expect(nBackFinishSchema.parse(payload)).toEqual(payload);
  });

  it("treats active in-progress step as not yet timed out in summary", () => {
    let state = createNBackSession(2, { random: createSeededRandom(10) });
    state = advanceNBackStep(advanceNBackStep(state)); // at step 2 (active)
    state = advanceNBackStep(state); // timed out step 2, now at step 3 (active)

    const summary = summarizeNBackSession(state);

    expect(summary.unanswered).toBe(1);
    expect(summary.decisions).toBe(0);
    expect(summary.canRecordResult).toBe(false);
    expect(toNBackFinishPayload(state)).toBeNull();
  });

  it("marks sessions below 10 decisions ineligible for leaderboard and 0-decision sessions unrecordable", () => {
    const nineDecisions = playSession(
      createNBackSession(2, { random: createSeededRandom(3) }),
      (step, isTarget) => (step < 11 ? (isTarget ? "match" : "no_match") : "timeout"),
    );

    const nineSummary = summarizeNBackSession(nineDecisions);
    expect(nineSummary.decisions).toBe(9);
    expect(nineSummary.eligibleForLeaderboard).toBe(false);
    expect(nineSummary.canRecordResult).toBe(true);
    expect(nBackFinishSchema.parse(toNBackFinishPayload(nineDecisions))).toEqual({
      level: 2,
      correct: 9,
      decisions: 9,
    });

    const zeroDecisions = playSession(
      createNBackSession(3, { random: createSeededRandom(3) }),
      () => "timeout",
    );
    const zeroSummary = summarizeNBackSession(zeroDecisions);
    expect(zeroSummary).toMatchObject({
      level: 3,
      decisionSteps: 21,
      decisions: 0,
      unanswered: 21,
      accuracy: 0,
      eligibleForLeaderboard: false,
      canRecordResult: false,
    });
    expect(toNBackFinishPayload(zeroDecisions)).toBeNull();
  });

  it("uses Math.random by default when no random source is passed", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0);
    const session = createNBackSession(2);

    expect(session.sequence).toHaveLength(24);
    expect(countNBackTargets(session.sequence, 2)).toBe(6);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("N-Back 2→3 promotion and unlocks", () => {
  it("parses server unlocked JSON safely and defaults missing/corrupt shapes to 2", () => {
    expect(resolveUnlockedNBackLevel({ level: 2 })).toBe(2);
    expect(resolveUnlockedNBackLevel({ level: 3 })).toBe(3);
    expect(resolveUnlockedNBackLevel({ level: 3, extra: true })).toBe(3);
    expect(resolveUnlockedNBackLevel(null)).toBe(2);
    expect(resolveUnlockedNBackLevel(undefined)).toBe(2);
    expect(resolveUnlockedNBackLevel({})).toBe(2);
    expect(resolveUnlockedNBackLevel({ level: 1 })).toBe(2);
    expect(resolveUnlockedNBackLevel({ level: 4 })).toBe(2);
    expect(resolveUnlockedNBackLevel({ level: "3" })).toBe(2);
  });

  it("allows 2-Back always and 3-Back only once unlocked", () => {
    expect(isNBackLevelUnlocked(2, 2)).toBe(true);
    expect(isNBackLevelUnlocked(3, 2)).toBe(false);
    expect(isNBackLevelUnlocked(2, 3)).toBe(true);
    expect(isNBackLevelUnlocked(3, 3)).toBe(true);
  });

  it("checks whether a session qualifies toward 2→3 promotion", () => {
    expect(
      doesSessionQualifyForPromotion({ level: 2, decisions: 22, accuracy: 80 }),
    ).toBe(true);
    expect(
      doesSessionQualifyForPromotion({ level: 2, decisions: 22, accuracy: 79.99 }),
    ).toBe(false);
    expect(
      doesSessionQualifyForPromotion({ level: 2, decisions: 9, accuracy: 100 }),
    ).toBe(false);
    expect(
      doesSessionQualifyForPromotion({ level: 2, decisions: 10, accuracy: 80 }),
    ).toBe(true);
    expect(
      doesSessionQualifyForPromotion({ level: 2, decisions: 0, accuracy: 0 }),
    ).toBe(false);
    expect(
      doesSessionQualifyForPromotion({ level: 3, decisions: 21, accuracy: 100 }),
    ).toBe(false);
  });

  it("promotes from 2-Back to 3-Back on the third cumulative >= 80% session", () => {
    const first = evaluateNBackPromotion({
      currentUnlockedLevel: 2,
      qualifyingTwoBackSessions: 0,
      session: { level: 2, decisions: 22, accuracy: 81.82 },
    });
    expect(first).toEqual({
      unlockedLevel: 2,
      promoted: false,
      qualifyingSessions: 1,
      sessionsRemainingToPromote: 2,
    });

    // A sub-80% session never resets or advances the cumulative count.
    const missed = evaluateNBackPromotion({
      currentUnlockedLevel: first.unlockedLevel,
      qualifyingTwoBackSessions: first.qualifyingSessions,
      session: { level: 2, decisions: 22, accuracy: 77.27 },
    });
    expect(missed).toEqual({
      unlockedLevel: 2,
      promoted: false,
      qualifyingSessions: 1,
      sessionsRemainingToPromote: 2,
    });

    const second = evaluateNBackPromotion({
      currentUnlockedLevel: missed.unlockedLevel,
      qualifyingTwoBackSessions: missed.qualifyingSessions,
      session: { level: 2, decisions: 20, accuracy: 80 },
    });
    expect(second).toEqual({
      unlockedLevel: 2,
      promoted: false,
      qualifyingSessions: 2,
      sessionsRemainingToPromote: 1,
    });

    const third = evaluateNBackPromotion({
      currentUnlockedLevel: second.unlockedLevel,
      qualifyingTwoBackSessions: second.qualifyingSessions,
      session: { level: 2, decisions: 22, accuracy: 90.91 },
    });
    expect(third).toEqual({
      unlockedLevel: 3,
      promoted: true,
      qualifyingSessions: 3,
      sessionsRemainingToPromote: 0,
    });
  });

  it("keeps 3-Back as the ceiling without demoting or re-promoting", () => {
    expect(
      evaluateNBackPromotion({
        currentUnlockedLevel: 3,
        qualifyingTwoBackSessions: 3,
        session: { level: 3, decisions: 21, accuracy: 50 },
      }),
    ).toEqual({
      unlockedLevel: 3,
      promoted: false,
      qualifyingSessions: 3,
      sessionsRemainingToPromote: 0,
    });

    expect(
      evaluateNBackPromotion({
        currentUnlockedLevel: 3,
        qualifyingTwoBackSessions: 3,
        session: { level: 2, decisions: 22, accuracy: 100 },
      }),
    ).toEqual({
      unlockedLevel: 3,
      promoted: false,
      qualifyingSessions: 3,
      sessionsRemainingToPromote: 0,
    });
  });

  it("rejects invalid promotion evaluation inputs", () => {
    expect(() =>
      evaluateNBackPromotion({
        currentUnlockedLevel: 1 as NBackLevel,
        qualifyingTwoBackSessions: 0,
      }),
    ).toThrow(RangeError);
    expect(() =>
      evaluateNBackPromotion({
        currentUnlockedLevel: 2,
        qualifyingTwoBackSessions: -1,
      }),
    ).toThrow(RangeError);
    expect(() =>
      doesSessionQualifyForPromotion({ level: 2, decisions: 10, accuracy: 101 }),
    ).toThrow(RangeError);
  });
});
