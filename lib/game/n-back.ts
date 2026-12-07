import { z } from "zod";

import {
  NBACK_MAX_LEVEL,
  NBACK_MIN_LEVEL,
  NBACK_PROMOTION_ACCURACY,
  NBACK_PROMOTION_SESSIONS,
  resolveNBackLevel,
} from "../progression/adaptive";
import { shuffle, type RandomSource } from "./shuffle";

/** Supported N-Back levels (PRD §5.14: 2-Back start, 3-Back ceiling). */
export const NBACK_LEVELS = [NBACK_MIN_LEVEL, NBACK_MAX_LEVEL] as const;

export type NBackLevel = (typeof NBACK_LEVELS)[number];

/** PRD §5.14: fixed 24-step sessions shown ~2 seconds per step. */
export const NBACK_SESSION_STEPS = 24;
export const NBACK_STEP_DURATION_MS = 2_000;

/**
 * 6 targets in a 24-step sequence = 25% of all steps (and 27.3% / 28.6% of
 * 2-Back / 3-Back decision steps), matching PRD §5.14 (~25–30% targets).
 */
export const NBACK_DEFAULT_TARGET_COUNT = 6;

/** PRD §5.11 & get_leaderboard SQL: minimum decisions for leaderboard ranking. */
export const NBACK_MIN_LEADERBOARD_DECISIONS = 10;

/**
 * Visually distinct Arabic letters across separate base glyph families (no
 * dot-only minimal pairs such as ب/ت or ج/ح) so 2-second recognition reflects
 * working memory rather than dot discrimination.
 */
export const NBACK_SYMBOLS = ["أ", "ب", "ج", "د", "س", "ع", "ك", "م"] as const;

export type NBackSymbol = (typeof NBACK_SYMBOLS)[number];

export const NBACK_SYMBOL_NAMES: Readonly<Record<NBackSymbol, string>> = {
  أ: "ألف",
  ب: "باء",
  ج: "جيم",
  د: "دال",
  س: "سين",
  ع: "عين",
  ك: "كاف",
  م: "ميم",
};

export type NBackChoice = "match" | "no_match";

export type NBackStepOutcome = "hit" | "miss" | "false_alarm" | "correct_rejection";

export interface NBackStepResponse {
  readonly choice: NBackChoice;
  readonly isTarget: boolean;
  readonly isCorrect: boolean;
  readonly outcome: NBackStepOutcome;
}

export type NBackSessionStatus = "playing" | "finished";

export interface NBackSessionState {
  readonly status: NBackSessionStatus;
  readonly level: NBackLevel;
  readonly sequence: readonly NBackSymbol[];
  readonly currentStep: number;
  readonly responses: readonly (NBackStepResponse | null)[];
}

export interface NBackSessionSummary {
  readonly level: NBackLevel;
  readonly totalSteps: number;
  readonly decisionSteps: number;
  readonly hits: number;
  readonly misses: number;
  readonly falseAlarms: number;
  readonly correctRejections: number;
  readonly unanswered: number;
  readonly correct: number;
  readonly decisions: number;
  readonly accuracy: number;
  readonly qualifiesForPromotion: boolean;
  readonly eligibleForLeaderboard: boolean;
  readonly canRecordResult: boolean;
}

/** Exact payload contract expected by POST /api/games/n-back/finish. */
export interface NBackFinishPayload {
  readonly level: NBackLevel;
  readonly correct: number;
  readonly decisions: number;
}

export interface GenerateNBackSequenceOptions<T extends string = NBackSymbol> {
  readonly stepCount?: number;
  readonly targetCount?: number;
  readonly symbols?: readonly T[];
  readonly random?: RandomSource;
}

export interface CreateNBackSessionOptions {
  readonly stepCount?: number;
  readonly targetCount?: number;
  readonly random?: RandomSource;
}

export interface NBackPromotionEvaluationInput {
  readonly currentUnlockedLevel: NBackLevel;
  readonly qualifyingTwoBackSessions: number;
  readonly session?: Pick<NBackSessionSummary, "level" | "decisions" | "accuracy">;
}

export interface NBackPromotionEvaluation {
  readonly unlockedLevel: NBackLevel;
  readonly promoted: boolean;
  readonly qualifyingSessions: number;
  readonly sessionsRemainingToPromote: number;
}

const nBackUnlockedSchema = z.object({
  level: z.union([z.literal(NBACK_MIN_LEVEL), z.literal(NBACK_MAX_LEVEL)]),
});

function assertValidNBackLevel(level: number): NBackLevel {
  if (level !== NBACK_MIN_LEVEL && level !== NBACK_MAX_LEVEL) {
    throw new RangeError(
      `N-Back level must be ${NBACK_MIN_LEVEL} or ${NBACK_MAX_LEVEL}.`,
    );
  }
  return level;
}

function assertNonNegativeSafeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function assertStepCount(stepCount: number, level: NBackLevel): number {
  if (!Number.isSafeInteger(stepCount) || stepCount <= level) {
    throw new RangeError(`N-Back step count must be an integer greater than ${level}.`);
  }
  return stepCount;
}

function pickRandomIndex(length: number, random: RandomSource): number {
  const value = random();

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Random source must return a finite number in [0, 1).");
  }

  return Math.floor(value * length);
}

/** Number of steps after the N warm-up stimuli where a comparison exists. */
export function nBackDecisionStepCount(
  level: NBackLevel,
  stepCount = NBACK_SESSION_STEPS,
): number {
  assertValidNBackLevel(level);
  assertStepCount(stepCount, level);
  return stepCount - level;
}

/** Whether a step index is past the N warm-up steps and inside the sequence. */
export function isNBackDecisionStep(
  stepIndex: number,
  level: NBackLevel,
  stepCount = NBACK_SESSION_STEPS,
): boolean {
  assertValidNBackLevel(level);
  assertStepCount(stepCount, level);
  return Number.isInteger(stepIndex) && stepIndex >= level && stepIndex < stepCount;
}

/** Whether the symbol at `stepIndex` matches the symbol `level` steps earlier. */
export function isNBackTargetAt(
  sequence: readonly string[],
  stepIndex: number,
  level: NBackLevel,
): boolean {
  assertValidNBackLevel(level);
  if (
    !Number.isInteger(stepIndex) ||
    stepIndex < level ||
    stepIndex >= sequence.length
  ) {
    return false;
  }
  return sequence[stepIndex] === sequence[stepIndex - level];
}

/** Counts actual N-back target positions across all decision steps in a sequence. */
export function countNBackTargets(
  sequence: readonly string[],
  level: NBackLevel,
): number {
  assertValidNBackLevel(level);
  let targets = 0;

  for (let index = level; index < sequence.length; index += 1) {
    if (sequence[index] === sequence[index - level]) {
      targets += 1;
    }
  }

  return targets;
}

/**
 * Generates an N-Back stimulus sequence with an exact target count. Target
 * positions are chosen uniformly from eligible decision indices (`>= level`),
 * and non-target positions explicitly exclude `sequence[i - level]` so no
 * unintended N-back matches can occur.
 */
export function generateNBackSequence(
  level: NBackLevel,
  options?: Omit<GenerateNBackSequenceOptions<NBackSymbol>, "symbols">,
): NBackSymbol[];
export function generateNBackSequence<T extends string>(
  level: NBackLevel,
  options: GenerateNBackSequenceOptions<T> & { readonly symbols: readonly T[] },
): T[];
export function generateNBackSequence<T extends string = NBackSymbol>(
  level: NBackLevel,
  options: GenerateNBackSequenceOptions<T> = {},
): T[] {
  assertValidNBackLevel(level);

  const stepCount = options.stepCount ?? NBACK_SESSION_STEPS;
  assertStepCount(stepCount, level);

  const random = options.random ?? Math.random;
  const rawSymbols = (options.symbols ?? NBACK_SYMBOLS) as readonly T[];
  const uniqueSymbols = [...new Set(rawSymbols)];

  if (uniqueSymbols.length < 2) {
    throw new RangeError(
      "N-Back symbol pool must contain at least 2 distinct symbols.",
    );
  }

  const decisionSteps = stepCount - level;
  const defaultTargets =
    stepCount === NBACK_SESSION_STEPS
      ? Math.min(NBACK_DEFAULT_TARGET_COUNT, decisionSteps)
      : Math.min(decisionSteps, Math.round(stepCount * 0.25));
  const targetCount = options.targetCount ?? defaultTargets;

  if (
    !Number.isSafeInteger(targetCount) ||
    targetCount < 0 ||
    targetCount > decisionSteps
  ) {
    throw new RangeError(
      `N-Back target count must be an integer between 0 and ${decisionSteps}.`,
    );
  }

  const eligibleIndices = Array.from(
    { length: decisionSteps },
    (_, offset) => offset + level,
  );
  const targetIndices = new Set(shuffle(eligibleIndices, random).slice(0, targetCount));

  const sequence: T[] = [];
  for (let index = 0; index < stepCount; index += 1) {
    if (index < level) {
      sequence.push(uniqueSymbols[pickRandomIndex(uniqueSymbols.length, random)]!);
    } else if (targetIndices.has(index)) {
      sequence.push(sequence[index - level]!);
    } else {
      const forbidden = sequence[index - level]!;
      const candidates = uniqueSymbols.filter((symbol) => symbol !== forbidden);
      sequence.push(candidates[pickRandomIndex(candidates.length, random)]!);
    }
  }

  return sequence;
}

/** Creates a fresh N-Back session starting at step 0. */
export function createNBackSession(
  level: NBackLevel,
  options: CreateNBackSessionOptions = {},
): NBackSessionState {
  assertValidNBackLevel(level);
  const sequence = generateNBackSequence(level, options);

  return {
    status: "playing",
    level,
    sequence,
    currentStep: 0,
    responses: new Array<NBackStepResponse | null>(sequence.length).fill(null),
  };
}

/** Returns the active stimulus symbol, or null once the session has finished. */
export function getCurrentNBackSymbol(state: NBackSessionState): NBackSymbol | null {
  if (state.status !== "playing") {
    return null;
  }
  return state.sequence[state.currentStep] ?? null;
}

/** Whether the player can currently submit a match/no-match decision. */
export function canRespondToCurrentNBackStep(state: NBackSessionState): boolean {
  return (
    state.status === "playing" &&
    isNBackDecisionStep(state.currentStep, state.level, state.sequence.length) &&
    state.responses[state.currentStep] === null
  );
}

/** Evaluates a single match/no-match choice against whether the step is a target. */
export function evaluateNBackChoice(
  isTarget: boolean,
  choice: NBackChoice,
): NBackStepResponse {
  if (isTarget) {
    return choice === "match"
      ? { choice, isTarget, isCorrect: true, outcome: "hit" }
      : { choice, isTarget, isCorrect: false, outcome: "miss" };
  }

  return choice === "no_match"
    ? { choice, isTarget, isCorrect: true, outcome: "correct_rejection" }
    : { choice, isTarget, isCorrect: false, outcome: "false_alarm" };
}

/**
 * Records the player's decision for the current step. Warm-up steps,
 * already-answered steps, and finished sessions are left unchanged so each step
 * can record at most one decision.
 */
export function submitNBackDecision(
  state: NBackSessionState,
  choice: NBackChoice,
): NBackSessionState {
  if (!canRespondToCurrentNBackStep(state)) {
    return state;
  }

  const isTarget = isNBackTargetAt(state.sequence, state.currentStep, state.level);
  const response = evaluateNBackChoice(isTarget, choice);
  const responses = [...state.responses];
  responses[state.currentStep] = response;

  return {
    ...state,
    responses,
  };
}

/**
 * Advances the session to the next stimulus (or transitions to `"finished"`
 * after the final step). Timed-out decision steps remain `null` and do not
 * count toward `decisions`.
 */
export function advanceNBackStep(state: NBackSessionState): NBackSessionState {
  if (state.status === "finished") {
    return state;
  }

  const nextStep = state.currentStep + 1;
  if (nextStep >= state.sequence.length) {
    return {
      ...state,
      status: "finished",
      currentStep: state.sequence.length,
    };
  }

  return {
    ...state,
    currentStep: nextStep,
  };
}

/**
 * Accuracy percentage `(hits + correct rejections) / decisions * 100` rounded
 * to 2 decimal places — matching Postgres `round(correct * 100 / decisions, 2)`.
 */
export function calculateNBackAccuracy(correct: number, decisions: number): number {
  assertNonNegativeSafeInteger(correct, "Correct responses");
  assertNonNegativeSafeInteger(decisions, "Decisions");

  if (correct > decisions) {
    throw new RangeError("Correct responses cannot exceed decisions.");
  }

  if (decisions === 0) {
    return 0;
  }

  return Math.round((correct * 10_000) / decisions) / 100;
}

/** Aggregates per-step hits, rejections, errors, timeouts, and accuracy. */
export function summarizeNBackSession(state: NBackSessionState): NBackSessionSummary {
  assertValidNBackLevel(state.level);
  const totalSteps = state.sequence.length;
  const decisionSteps = Math.max(0, totalSteps - state.level);

  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  let correctRejections = 0;
  let unanswered = 0;

  for (let index = state.level; index < totalSteps; index += 1) {
    const response = state.responses[index] ?? null;

    if (response === null) {
      if (state.status === "finished" || index < state.currentStep) {
        unanswered += 1;
      }
      continue;
    }

    switch (response.outcome) {
      case "hit":
        hits += 1;
        break;
      case "miss":
        misses += 1;
        break;
      case "false_alarm":
        falseAlarms += 1;
        break;
      case "correct_rejection":
        correctRejections += 1;
        break;
    }
  }

  const correct = hits + correctRejections;
  const decisions = hits + misses + falseAlarms + correctRejections;
  const accuracy = calculateNBackAccuracy(correct, decisions);

  return {
    level: state.level,
    totalSteps,
    decisionSteps,
    hits,
    misses,
    falseAlarms,
    correctRejections,
    unanswered,
    correct,
    decisions,
    accuracy,
    qualifiesForPromotion: doesSessionQualifyForPromotion({
      level: state.level,
      decisions,
      accuracy,
    }),
    eligibleForLeaderboard: decisions >= NBACK_MIN_LEADERBOARD_DECISIONS,
    canRecordResult: state.status === "finished" && decisions >= 1,
  };
}

/** Builds the POST /api/games/n-back/finish payload, or null when unrecordable. */
export function toNBackFinishPayload(
  state: NBackSessionState,
): NBackFinishPayload | null {
  const summary = summarizeNBackSession(state);
  if (!summary.canRecordResult) {
    return null;
  }

  return {
    level: summary.level,
    correct: summary.correct,
    decisions: summary.decisions,
  };
}

/** Parses `game_progress.unlocked` for `n_back`, defaulting to 2-Back. */
export function resolveUnlockedNBackLevel(unlocked: unknown): NBackLevel {
  const parsed = nBackUnlockedSchema.safeParse(unlocked);
  return parsed.success ? parsed.data.level : NBACK_MIN_LEVEL;
}

/** Players may always replay 2-Back even after unlocking 3-Back (PRD §5.14). */
export function isNBackLevelUnlocked(
  requestedLevel: NBackLevel,
  unlockedLevel: NBackLevel,
): boolean {
  assertValidNBackLevel(requestedLevel);
  assertValidNBackLevel(unlockedLevel);
  return requestedLevel <= unlockedLevel;
}

/** Whether a 2-Back session meets the >= 10 decisions and >= 80% accuracy bar toward 3-Back. */
export function doesSessionQualifyForPromotion(
  summary: Pick<NBackSessionSummary, "level" | "decisions" | "accuracy">,
): boolean {
  assertValidNBackLevel(summary.level);
  assertNonNegativeSafeInteger(summary.decisions, "Decisions");

  if (
    !Number.isFinite(summary.accuracy) ||
    summary.accuracy < 0 ||
    summary.accuracy > 100
  ) {
    throw new RangeError("N-Back accuracy must be between 0 and 100.");
  }

  return (
    summary.level === NBACK_MIN_LEVEL &&
    summary.decisions >= NBACK_MIN_LEADERBOARD_DECISIONS &&
    summary.accuracy >= NBACK_PROMOTION_ACCURACY
  );
}

/**
 * Evaluates 2→3 promotion against `resolveNBackLevel` (lib/progression/adaptive).
 * Only qualifying 2-Back sessions (`accuracy >= 80%`) advance the count; 3-Back
 * stays at the ceiling and never demotes.
 */
export function evaluateNBackPromotion(
  input: NBackPromotionEvaluationInput,
): NBackPromotionEvaluation {
  const currentUnlockedLevel = assertValidNBackLevel(input.currentUnlockedLevel);
  const qualifyingTwoBackSessions = assertNonNegativeSafeInteger(
    input.qualifyingTwoBackSessions,
    "Qualifying 2-Back sessions",
  );
  const qualifies =
    input.session !== undefined && doesSessionQualifyForPromotion(input.session);

  if (currentUnlockedLevel === NBACK_MAX_LEVEL) {
    return {
      unlockedLevel: NBACK_MAX_LEVEL,
      promoted: false,
      qualifyingSessions: qualifyingTwoBackSessions,
      sessionsRemainingToPromote: 0,
    };
  }

  const nextQualifyingSessions = qualifies
    ? qualifyingTwoBackSessions + 1
    : qualifyingTwoBackSessions;
  const unlockedLevel = assertValidNBackLevel(
    resolveNBackLevel(currentUnlockedLevel, nextQualifyingSessions),
  );

  return {
    unlockedLevel,
    promoted: unlockedLevel > currentUnlockedLevel,
    qualifyingSessions: nextQualifyingSessions,
    sessionsRemainingToPromote:
      unlockedLevel === NBACK_MAX_LEVEL
        ? 0
        : Math.max(0, NBACK_PROMOTION_SESSIONS - nextQualifyingSessions),
  };
}
