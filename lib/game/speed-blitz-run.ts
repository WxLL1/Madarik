// Pure client-side run state machine and display helpers for /speed-blitz
// (PRD §5.16). Zero React or Next.js imports — verified by purity.test.ts.
// Server acks remain the single source of truth for correctness, score, and
// combo; this module manages tier-bucket sequencing, pending answer locks,
// countdown formatting, and safe RTL question parsing.

import { z } from "zod";

import {
  BLITZ_OPTION_COUNT,
  BLITZ_QUESTION_TYPES,
  type BlitzQuestionType,
} from "./speed-blitz-core";
import { getBlitzTierForCombo, type BlitzTier } from "../progression/speed-blitz";

const publicOptionTextSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Must not be empty")
  .refine(
    (value) => !/[\u0660-\u0669]/.test(value),
    "Must use Western digits 0-9, never Arabic-Indic numerals",
  )
  .refine((value) => value.length <= 60, "Must stay within 60 characters");

/** Public display-only question payload (machine metadata stripped server-side). */
export const blitzPublicPayloadSchema = z.strictObject({
  kind: z.enum(BLITZ_QUESTION_TYPES),
  prompt: z.string().refine((value) => value.trim().length > 0, "Must not be empty"),
  options: z.array(publicOptionTextSchema).length(BLITZ_OPTION_COUNT),
});
export type BlitzPublicPayload = z.infer<typeof blitzPublicPayloadSchema>;

/** One question issued to the client at run start, without its answer. */
export const blitzIssuedQuestionSchema = z.strictObject({
  id: z.number().int().positive(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  payload: blitzPublicPayloadSchema,
});
export type BlitzIssuedQuestion = z.infer<typeof blitzIssuedQuestionSchema>;

/** Server per-answer acknowledgment used to reconcile score, combo, and tier. */
export const blitzAnswerAckSchema = z.strictObject({
  correct: z.boolean(),
  points: z.number().int().min(0),
  score: z.number().int().min(0),
  combo: z.number().int().min(0),
  max_combo: z.number().int().min(0),
});
export type BlitzAnswerAck = z.infer<typeof blitzAnswerAckSchema>;

export type BlitzRunMode = "signed_in" | "guest";

export type BlitzRunStatus = "playing" | "finished";

export interface BlitzLastFeedback {
  readonly questionId: number;
  readonly selectedAnswer: string;
  readonly correct: boolean;
  readonly points: number;
  readonly comboAfter: number;
}

export interface BlitzRunSummaryStats {
  readonly score: number;
  readonly maxCombo: number;
  readonly correct: number;
  readonly wrong: number;
}

export interface BlitzRunSessionState {
  readonly status: BlitzRunStatus;
  readonly mode: BlitzRunMode;
  readonly runId: string;
  readonly buckets: Readonly<Record<BlitzTier, readonly BlitzIssuedQuestion[]>>;
  readonly cursors: Readonly<Record<BlitzTier, number>>;
  readonly currentQuestion: BlitzIssuedQuestion | null;
  readonly currentTier: BlitzTier;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly correct: number;
  readonly wrong: number;
  readonly pendingQuestionId: number | null;
  readonly pendingAnswer: string | null;
  readonly lastFeedback: BlitzLastFeedback | null;
  readonly exhausted: boolean;
  readonly endedEarly: boolean;
}

export function createBlitzRunSession(input: {
  readonly mode: BlitzRunMode;
  readonly runId: string;
  readonly questions: readonly BlitzIssuedQuestion[];
}): BlitzRunSessionState {
  const tier1: BlitzIssuedQuestion[] = [];
  const tier2: BlitzIssuedQuestion[] = [];
  const tier3: BlitzIssuedQuestion[] = [];

  for (const question of input.questions) {
    if (question.tier === 1) {
      tier1.push(question);
    } else if (question.tier === 2) {
      tier2.push(question);
    } else {
      tier3.push(question);
    }
  }

  const initialTier: BlitzTier = getBlitzTierForCombo(0);
  const firstQuestion = tier1[0] ?? null;

  return {
    status: "playing",
    mode: input.mode,
    runId: input.runId,
    buckets: { 1: tier1, 2: tier2, 3: tier3 },
    cursors: {
      1: firstQuestion === null ? 0 : 1,
      2: 0,
      3: 0,
    },
    currentQuestion: firstQuestion,
    currentTier: initialTier,
    score: 0,
    combo: 0,
    maxCombo: 0,
    correct: 0,
    wrong: 0,
    pendingQuestionId: null,
    pendingAnswer: null,
    lastFeedback: null,
    exhausted: firstQuestion === null,
    endedEarly: false,
  };
}

/**
 * Locks the active question while an answer request is in flight so rapid
 * double-clicks or keyboard presses cannot fire out-of-order tier submissions.
 */
export function beginBlitzAnswer(
  state: BlitzRunSessionState,
  questionId: number,
  answer: string,
): BlitzRunSessionState {
  if (
    state.status !== "playing" ||
    state.pendingQuestionId !== null ||
    state.currentQuestion === null ||
    state.currentQuestion.id !== questionId ||
    !state.currentQuestion.payload.options.includes(answer)
  ) {
    return state;
  }

  return {
    ...state,
    pendingQuestionId: questionId,
    pendingAnswer: answer,
  };
}

/** Releases the pending lock after a recoverable submission failure. */
export function cancelBlitzAnswerPending(
  state: BlitzRunSessionState,
): BlitzRunSessionState {
  if (state.pendingQuestionId === null && state.pendingAnswer === null) {
    return state;
  }

  return {
    ...state,
    pendingQuestionId: null,
    pendingAnswer: null,
  };
}

/**
 * Reconciles the run with a server answer acknowledgment and pulls the next
 * question from the tier bucket matching the new live combo.
 */
export function applyBlitzAnswerAck(
  state: BlitzRunSessionState,
  ack: BlitzAnswerAck,
): BlitzRunSessionState {
  if (state.status !== "playing" || state.currentQuestion === null) {
    return state;
  }

  const answeredQuestionId = state.currentQuestion.id;
  const selectedAnswer = state.pendingAnswer ?? "";
  const nextTier = getBlitzTierForCombo(ack.combo);
  const nextCursor = state.cursors[nextTier];
  const nextQuestion = state.buckets[nextTier][nextCursor] ?? null;

  return {
    ...state,
    score: ack.score,
    combo: ack.combo,
    maxCombo: ack.max_combo,
    correct: ack.correct ? state.correct + 1 : state.correct,
    wrong: ack.correct ? state.wrong : state.wrong + 1,
    currentTier: nextTier,
    currentQuestion: nextQuestion,
    cursors:
      nextQuestion === null
        ? state.cursors
        : { ...state.cursors, [nextTier]: nextCursor + 1 },
    pendingQuestionId: null,
    pendingAnswer: null,
    lastFeedback: {
      questionId: answeredQuestionId,
      selectedAnswer,
      correct: ack.correct,
      points: ack.points,
      comboAfter: ack.combo,
    },
    exhausted: nextQuestion === null,
  };
}

export function finishBlitzRunSession(
  state: BlitzRunSessionState,
  options: {
    readonly endedEarly?: boolean;
    readonly finalRun?: BlitzRunSummaryStats;
  } = {},
): BlitzRunSessionState {
  if (state.status === "finished" && options.finalRun === undefined) {
    return state;
  }

  const finalRun = options.finalRun;
  return {
    ...state,
    status: "finished",
    currentQuestion: null,
    pendingQuestionId: null,
    pendingAnswer: null,
    score: finalRun?.score ?? state.score,
    maxCombo: finalRun?.maxCombo ?? state.maxCombo,
    correct: finalRun?.correct ?? state.correct,
    wrong: finalRun?.wrong ?? state.wrong,
    endedEarly: options.endedEarly ?? state.endedEarly,
  };
}

/** Formats remaining milliseconds into Western `m:ss` countdown text. */
export function formatBlitzCountdown(remainingMs: number): string {
  const clampedMs = Math.max(0, remainingMs);
  const totalSeconds = Math.ceil(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function calculateBlitzAccuracy(correct: number, wrong: number): number {
  const total = correct + wrong;
  if (total <= 0) {
    return 0;
  }
  return Math.round((correct * 100) / total);
}

export interface BlitzQuestionDisplay {
  readonly kind: BlitzQuestionType;
  readonly stem: string;
  readonly expression: string | null;
  readonly tokens: readonly string[];
}

const ARITHMETIC_PREFIX = "احسب: ";
const SEQUENCE_PREFIX = "ما العدد الناقص في المتتالية؟ ";
const PATTERN_PREFIX = "ما العنصر التالي في النمط؟ ";

/**
 * Splits a public question prompt into an Arabic stem plus isolated math
 * expression or RTL sequence tokens, so arithmetic signs (−, ÷) never reverse
 * in RTL and sequences/patterns read naturally right-to-left.
 */
export function parseBlitzQuestionDisplay(
  payload: BlitzPublicPayload,
): BlitzQuestionDisplay {
  const { kind, prompt } = payload;

  if (kind === "arithmetic" && prompt.startsWith(ARITHMETIC_PREFIX)) {
    const expression = prompt.slice(ARITHMETIC_PREFIX.length).trim();
    if (expression.length > 0) {
      return {
        kind,
        stem: "احسب",
        expression,
        tokens: [],
      };
    }
  }

  if (kind === "sequence" && prompt.startsWith(SEQUENCE_PREFIX)) {
    const body = prompt.slice(SEQUENCE_PREFIX.length).trim();
    const tokens = body
      .split("،")
      .map((token) => token.trim())
      .filter((token) => token.length > 0);
    if (tokens.length > 0) {
      return {
        kind,
        stem: "ما العدد الناقص في المتتالية؟",
        expression: null,
        tokens,
      };
    }
  }

  if (kind === "pattern" && prompt.startsWith(PATTERN_PREFIX)) {
    const body = prompt.slice(PATTERN_PREFIX.length).trim();
    const tokens = body
      .split("،")
      .map((token) => token.trim())
      .filter((token) => token.length > 0);
    if (tokens.length > 0) {
      return {
        kind,
        stem: "ما العنصر التالي في النمط؟",
        expression: null,
        tokens: [...tokens, "؟"],
      };
    }
  }

  return {
    kind,
    stem: prompt,
    expression: null,
    tokens: [],
  };
}
