import { describe, expect, it } from "vitest";

import {
  blitzAnswerSchema,
  blitzFinishSchema,
  dailyDraftSchema,
  dailyFinishSchema,
  dailyVerifySchema,
  logicSizeSchema,
  logicSubmitSchema,
  matrixFinishSchema,
  nBackFinishSchema,
  reverseRecallFinishSchema,
  sudokuSizeSchema,
  sudokuSubmitSchema,
  wordConnectionsFinishSchema,
} from "@/lib/api/game-payloads";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import { MATRIX_MAX_LEVEL } from "@/lib/game/matrix";

const UUID = "4f9a6c2e-3b1d-4a7f-9c8e-2d5b6a7c8e9f";

const WIN_GUESSES = [
  [1, 1, 1, 1],
  [2, 2, 2, 2],
  [3, 3, 3, 3],
  [4, 4, 4, 4],
];

const PLAN_STAGES = buildDailyStagePlan("2026-12-01").map((slot) => ({
  stageIndex: slot.stageIndex,
  game: slot.game,
  difficulty: slot.difficulty,
  passed: true,
  mistakes: 0,
  timeMs: 12_000,
}));

describe("dailyFinishSchema", () => {
  it("accepts a consistent 6-stage win and loss bundle", () => {
    expect(
      dailyFinishSchema.parse({
        outcome: "win",
        stages_passed: 6,
        total_mistakes: 0,
        stages: PLAN_STAGES,
      }),
    ).toEqual({
      outcome: "win",
      stages_passed: 6,
      total_mistakes: 0,
      stages: PLAN_STAGES,
    });

    const lossStages = PLAN_STAGES.map((stage, index) =>
      index === 2 ? { ...stage, passed: false, mistakes: 2 } : stage,
    );
    expect(
      dailyFinishSchema.parse({
        outcome: "loss",
        stages_passed: 5,
        total_mistakes: 2,
        stages: lossStages,
      }),
    ).toEqual({
      outcome: "loss",
      stages_passed: 5,
      total_mistakes: 2,
      stages: lossStages,
    });
  });

  it("rejects mismatched stage counts, duplicate games, and unknown keys", () => {
    expect(
      dailyFinishSchema.safeParse({
        outcome: "win",
        stages_passed: 6,
        total_mistakes: 0,
        stages: PLAN_STAGES.slice(0, 5),
      }).success,
    ).toBe(false);

    expect(
      dailyFinishSchema.safeParse({
        outcome: "win",
        stages_passed: 5,
        total_mistakes: 0,
        stages: PLAN_STAGES.map((stage, index) =>
          index === 0 ? { ...stage, passed: false } : stage,
        ),
      }).success,
    ).toBe(false);

    expect(
      dailyFinishSchema.safeParse({
        outcome: "win",
        stages_passed: 6,
        total_mistakes: 0,
        stages: PLAN_STAGES,
        xp: 500,
      }).success,
    ).toBe(false);
  });
});

describe("dailyDraftSchema & dailyVerifySchema", () => {
  it("validates sequential drafts and daily verification requests", () => {
    expect(
      dailyDraftSchema.parse({
        currentStageIndex: 2,
        completedStages: PLAN_STAGES.slice(0, 2),
      }),
    ).toEqual({
      currentStageIndex: 2,
      completedStages: PLAN_STAGES.slice(0, 2),
    });

    expect(
      dailyDraftSchema.safeParse({
        currentStageIndex: 3,
        completedStages: PLAN_STAGES.slice(0, 2),
      }).success,
    ).toBe(false);

    expect(
      dailyVerifySchema.safeParse({
        game: "sudoku",
        stageIndex: 1,
        difficulty: "easy",
        grid: [[1]],
      }).success,
    ).toBe(true);
    expect(
      dailyVerifySchema.safeParse({
        game: "matrix",
        stageIndex: 1,
        difficulty: "easy",
        grid: [],
      }).success,
    ).toBe(false);
  });
});

describe("wordConnectionsFinishSchema", () => {
  it("accepts a win and loss with puzzle_id and consistent guess rows", () => {
    expect(
      wordConnectionsFinishSchema.parse({
        puzzle_id: UUID,
        outcome: "win",
        mistakes: 0,
        guesses: WIN_GUESSES,
      }),
    ).toEqual({
      puzzle_id: UUID,
      outcome: "win",
      mistakes: 0,
      guesses: WIN_GUESSES,
    });

    expect(
      wordConnectionsFinishSchema.safeParse({
        puzzle_id: UUID,
        outcome: "loss",
        mistakes: 3,
        guesses: [
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
        ],
      }).success,
    ).toBe(false);
  });
});

describe("matrixFinishSchema", () => {
  it("accepts levels 1 through the matrix cap", () => {
    expect(matrixFinishSchema.parse({ best_level: 1 }).best_level).toBe(1);
    expect(matrixFinishSchema.parse({ best_level: MATRIX_MAX_LEVEL }).best_level).toBe(
      MATRIX_MAX_LEVEL,
    );
  });

  it("rejects out-of-range and fractional levels", () => {
    expect(matrixFinishSchema.safeParse({ best_level: 0 }).success).toBe(false);
    expect(
      matrixFinishSchema.safeParse({ best_level: MATRIX_MAX_LEVEL + 1 }).success,
    ).toBe(false);
    expect(matrixFinishSchema.safeParse({ best_level: 2.5 }).success).toBe(false);
  });
});

describe("nBackFinishSchema", () => {
  it("accepts a consistent 24-step session", () => {
    expect(nBackFinishSchema.parse({ level: 2, correct: 18, decisions: 24 })).toEqual({
      level: 2,
      correct: 18,
      decisions: 24,
    });
  });

  it("rejects inconsistent counters and unsupported levels", () => {
    expect(
      nBackFinishSchema.safeParse({ level: 2, correct: 25, decisions: 24 }).success,
    ).toBe(false);
    expect(
      nBackFinishSchema.safeParse({ level: 2, correct: 1, decisions: 0 }).success,
    ).toBe(false);
    expect(
      nBackFinishSchema.safeParse({ level: 4, correct: 1, decisions: 1 }).success,
    ).toBe(false);
  });
});

describe("reverseRecallFinishSchema", () => {
  it("accepts a zero-success session and the 9-digit ceiling", () => {
    expect(
      reverseRecallFinishSchema.parse({
        levels_completed: 0,
        best_length: 3,
      }),
    ).toEqual({ levels_completed: 0, best_length: 3 });
    expect(
      reverseRecallFinishSchema.parse({
        levels_completed: 6,
        best_length: 9,
      }),
    ).toEqual({ levels_completed: 6, best_length: 9 });
  });

  it("rejects lengths that do not follow the +1-per-success rule", () => {
    expect(
      reverseRecallFinishSchema.safeParse({
        levels_completed: 2,
        best_length: 4,
      }).success,
    ).toBe(false);
    expect(
      reverseRecallFinishSchema.safeParse({
        levels_completed: 7,
        best_length: 10,
      }).success,
    ).toBe(false);
  });
});

describe("solution submission schemas", () => {
  it("accepts a challenge token or logic puzzle id with solution payloads", () => {
    expect(
      sudokuSubmitSchema.parse({
        challenge_token: "signed.challenge.token",
        solution: [1, 2, 3, 4],
      }),
    ).toEqual({
      challenge_token: "signed.challenge.token",
      solution: [1, 2, 3, 4],
    });
    expect(
      logicSubmitSchema.parse({
        puzzle_id: 7,
        mapping: { علي: "أحمر" },
      }),
    ).toEqual({ puzzle_id: 7, mapping: { علي: "أحمر" } });
  });

  it("rejects empty or missing challenge tokens and legacy puzzle_id payloads", () => {
    expect(
      sudokuSubmitSchema.safeParse({ challenge_token: "", solution: [] }).success,
    ).toBe(false);
    expect(sudokuSubmitSchema.safeParse({ puzzle_id: 12, solution: [] }).success).toBe(
      false,
    );
    expect(sudokuSubmitSchema.safeParse({ solution: [] }).success).toBe(false);
    expect(logicSubmitSchema.safeParse({ mapping: {} }).success).toBe(false);
  });
});

describe("blitz schemas", () => {
  it("accepts an issued question answer and a run finish", () => {
    expect(
      blitzAnswerSchema.parse({
        run_id: UUID,
        question_id: 3,
        answer: "12",
      }),
    ).toEqual({ run_id: UUID, question_id: 3, answer: "12" });
    expect(blitzFinishSchema.parse({ run_id: UUID })).toEqual({ run_id: UUID });
  });

  it("rejects malformed run ids, empty answers, and oversized answers", () => {
    expect(
      blitzAnswerSchema.safeParse({
        run_id: "not-a-uuid",
        question_id: 3,
        answer: "12",
      }).success,
    ).toBe(false);
    expect(
      blitzAnswerSchema.safeParse({
        run_id: UUID,
        question_id: 3,
        answer: "",
      }).success,
    ).toBe(false);
    expect(
      blitzAnswerSchema.safeParse({
        run_id: UUID,
        question_id: 3,
        answer: "x".repeat(201),
      }).success,
    ).toBe(false);
  });
});

describe("size query schemas", () => {
  it("accepts only the approved sizes", () => {
    expect(sudokuSizeSchema.options).toEqual(["4", "6", "9"]);
    expect(logicSizeSchema.options).toEqual(["3", "4"]);
    expect(sudokuSizeSchema.safeParse("5").success).toBe(false);
    expect(logicSizeSchema.safeParse(null).success).toBe(false);
  });
});
