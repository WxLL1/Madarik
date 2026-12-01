import { describe, expect, it } from "vitest";

import {
  applyBlitzAnswerAck,
  beginBlitzAnswer,
  calculateBlitzAccuracy,
  cancelBlitzAnswerPending,
  createBlitzRunSession,
  finishBlitzRunSession,
  formatBlitzCountdown,
  parseBlitzQuestionDisplay,
  type BlitzIssuedQuestion,
} from "@/lib/game/speed-blitz-run";

function makeQuestion(
  id: number,
  tier: 1 | 2 | 3,
  prompt = `احسب: ${id} + 1`,
): BlitzIssuedQuestion {
  return {
    id,
    tier,
    payload: {
      kind: "arithmetic",
      prompt,
      options: [String(id + 1), String(id + 2), String(id + 3), String(id)],
    },
  };
}

const SAMPLE_QUESTIONS: readonly BlitzIssuedQuestion[] = [
  makeQuestion(1, 1),
  makeQuestion(2, 1),
  makeQuestion(3, 1),
  makeQuestion(4, 1),
  makeQuestion(11, 2),
  makeQuestion(12, 2),
  makeQuestion(13, 2),
  makeQuestion(21, 3),
];

describe("speed-blitz-run state machine", () => {
  it("starts at tier 1 with the first tier-1 question", () => {
    const session = createBlitzRunSession({
      mode: "signed_in",
      runId: "run-1",
      questions: SAMPLE_QUESTIONS,
    });

    expect(session.status).toBe("playing");
    expect(session.currentTier).toBe(1);
    expect(session.currentQuestion?.id).toBe(1);
    expect(session.cursors).toEqual({ 1: 1, 2: 0, 3: 0 });
    expect(session.exhausted).toBe(false);
  });

  it("escalates tiers along combo 3 and 6 and resets to tier 1 on a miss", () => {
    let state = createBlitzRunSession({
      mode: "signed_in",
      runId: "run-1",
      questions: SAMPLE_QUESTIONS,
    });

    // 3 consecutive hits reach combo 3 → tier 2.
    state = beginBlitzAnswer(state, 1, "2");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 2,
      score: 2,
      combo: 1,
      max_combo: 1,
    });
    expect(state.currentTier).toBe(1);
    expect(state.currentQuestion?.id).toBe(2);

    state = beginBlitzAnswer(state, 2, "3");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 2,
      score: 4,
      combo: 2,
      max_combo: 2,
    });
    expect(state.currentTier).toBe(1);
    expect(state.currentQuestion?.id).toBe(3);

    state = beginBlitzAnswer(state, 3, "4");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 2,
      score: 6,
      combo: 3,
      max_combo: 3,
    });
    expect(state.currentTier).toBe(2);
    expect(state.currentQuestion?.id).toBe(11);
    expect(state.lastFeedback).toEqual({
      questionId: 3,
      selectedAnswer: "4",
      correct: true,
      points: 2,
      comboAfter: 3,
    });

    // 3 more hits reach combo 6 → tier 3.
    state = beginBlitzAnswer(state, 11, "12");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 4,
      score: 10,
      combo: 4,
      max_combo: 4,
    });
    state = beginBlitzAnswer(state, 12, "13");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 4,
      score: 14,
      combo: 5,
      max_combo: 5,
    });
    state = beginBlitzAnswer(state, 13, "14");
    state = applyBlitzAnswerAck(state, {
      correct: true,
      points: 4,
      score: 18,
      combo: 6,
      max_combo: 6,
    });
    expect(state.currentTier).toBe(3);
    expect(state.currentQuestion?.id).toBe(21);

    // A wrong answer drops back to tier 1 using the next unasked tier-1 item.
    state = beginBlitzAnswer(state, 21, "21");
    state = applyBlitzAnswerAck(state, {
      correct: false,
      points: 0,
      score: 18,
      combo: 0,
      max_combo: 6,
    });
    expect(state.currentTier).toBe(1);
    expect(state.currentQuestion?.id).toBe(4);
    expect(state.correct).toBe(6);
    expect(state.wrong).toBe(1);
    expect(state.maxCombo).toBe(6);
  });

  it("locks pending answers and rejects mismatched or duplicate locks", () => {
    let state = createBlitzRunSession({
      mode: "guest",
      runId: "guest",
      questions: SAMPLE_QUESTIONS,
    });

    // Rejects unknown answer option or wrong question id.
    expect(beginBlitzAnswer(state, 999, "2")).toBe(state);
    expect(beginBlitzAnswer(state, 1, "999")).toBe(state);

    state = beginBlitzAnswer(state, 1, "2");
    expect(state.pendingQuestionId).toBe(1);
    expect(state.pendingAnswer).toBe("2");

    // Ignores second lock while pending.
    expect(beginBlitzAnswer(state, 1, "3")).toBe(state);

    // Cancels cleanly on transient failure.
    state = cancelBlitzAnswerPending(state);
    expect(state.pendingQuestionId).toBeNull();
    expect(state.pendingAnswer).toBeNull();
  });

  it("marks exhausted when the target tier bucket runs out", () => {
    let state = createBlitzRunSession({
      mode: "signed_in",
      runId: "run-1",
      questions: [makeQuestion(1, 1)],
    });

    state = beginBlitzAnswer(state, 1, "2");
    state = applyBlitzAnswerAck(state, {
      correct: false,
      points: 0,
      score: 0,
      combo: 0,
      max_combo: 0,
    });

    expect(state.exhausted).toBe(true);
    expect(state.currentQuestion).toBeNull();
  });

  it("reconciles finished state with final server run summary", () => {
    let state = createBlitzRunSession({
      mode: "signed_in",
      runId: "run-1",
      questions: SAMPLE_QUESTIONS,
    });
    state = finishBlitzRunSession(state, {
      endedEarly: true,
      finalRun: { score: 42, maxCombo: 7, correct: 11, wrong: 2 },
    });

    expect(state.status).toBe("finished");
    expect(state.endedEarly).toBe(true);
    expect(state.currentQuestion).toBeNull();
    expect(state.score).toBe(42);
    expect(state.maxCombo).toBe(7);
    expect(state.correct).toBe(11);
    expect(state.wrong).toBe(2);
  });
});

describe("formatting and display helpers", () => {
  it("formats countdown using ceiling seconds in Western m:ss", () => {
    expect(formatBlitzCountdown(90_000)).toBe("1:30");
    expect(formatBlitzCountdown(89_100)).toBe("1:30");
    expect(formatBlitzCountdown(60_000)).toBe("1:00");
    expect(formatBlitzCountdown(9_001)).toBe("0:10");
    expect(formatBlitzCountdown(500)).toBe("0:01");
    expect(formatBlitzCountdown(0)).toBe("0:00");
    expect(formatBlitzCountdown(-1_200)).toBe("0:00");
  });

  it("calculates rounded accuracy safely", () => {
    expect(calculateBlitzAccuracy(0, 0)).toBe(0);
    expect(calculateBlitzAccuracy(9, 1)).toBe(90);
    expect(calculateBlitzAccuracy(2, 1)).toBe(67);
  });

  it("parses all four question types into safe RTL display pieces", () => {
    expect(
      parseBlitzQuestionDisplay({
        kind: "arithmetic",
        prompt: "احسب: 24 ÷ 6",
        options: ["4", "3", "6", "8"],
      }),
    ).toEqual({
      kind: "arithmetic",
      stem: "احسب",
      expression: "24 ÷ 6",
      tokens: [],
    });

    expect(
      parseBlitzQuestionDisplay({
        kind: "sequence",
        prompt: "ما العدد الناقص في المتتالية؟ 2، 4، ؟، 8",
        options: ["6", "5", "7", "10"],
      }),
    ).toEqual({
      kind: "sequence",
      stem: "ما العدد الناقص في المتتالية؟",
      expression: null,
      tokens: ["2", "4", "؟", "8"],
    });

    expect(
      parseBlitzQuestionDisplay({
        kind: "pattern",
        prompt: "ما العنصر التالي في النمط؟ شمس، قمر، شمس، قمر",
        options: ["شمس", "قمر", "نجم", "سحاب"],
      }),
    ).toEqual({
      kind: "pattern",
      stem: "ما العنصر التالي في النمط؟",
      expression: null,
      tokens: ["شمس", "قمر", "شمس", "قمر", "؟"],
    });

    expect(
      parseBlitzQuestionDisplay({
        kind: "odd_one_out",
        prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
        options: ["أسد", "قط", "تفاح", "نمر"],
      }),
    ).toEqual({
      kind: "odd_one_out",
      stem: "أيّ كلمة لا تنتمي إلى المجموعة؟",
      expression: null,
      tokens: [],
    });
  });
});
