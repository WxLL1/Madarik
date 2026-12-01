import { z } from "zod";

import { gameResultSummarySchema } from "@/lib/api/game-result";
import {
  blitzAnswerAckSchema,
  blitzIssuedQuestionSchema,
  blitzPublicPayloadSchema,
} from "@/lib/game/speed-blitz-run";
import { BLITZ_MAX_RUNS_PER_DAY } from "@/lib/progression/speed-blitz";

/**
 * Shared API contracts for Weekend Speed Blitz (PRD §5.16, §8):
 * - Start/Guest-start strip machine-validation metadata (`categories`, `rule`,
 *   `cycle`, `a/b/op`) so nothing leaks hints or answers to the client.
 * - `GET /api/games/speed-blitz/state` exposes today's remaining runs, current
 *   weekly best closed score, and all-time personal best for signed-in users.
 */

const INTERNAL_PAYLOAD_METADATA_KEYS = new Set([
  "a",
  "b",
  "op",
  "rule",
  "missingIndex",
  "termsCount",
  "categories",
  "cycle",
  "shownCount",
]);

/**
 * Strips internal bank-validation metadata from a question payload before
 * sending it to the client. Returns the strict `{ kind, prompt, options }`
 * shape for production DB rows, while leaving minimal test stubs intact.
 */
export function sanitizeBlitzQuestionPayload(rawPayload: unknown): unknown {
  if (
    typeof rawPayload !== "object" ||
    rawPayload === null ||
    Array.isArray(rawPayload)
  ) {
    return rawPayload;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawPayload)) {
    if (!INTERNAL_PAYLOAD_METADATA_KEYS.has(key)) {
      sanitized[key] = value;
    }
  }

  const parsedPublic = blitzPublicPayloadSchema.safeParse(sanitized);
  return parsedPublic.success ? parsedPublic.data : sanitized;
}

export const blitzStartResponseSchema = z.strictObject({
  run_id: z.string().uuid(),
  questions: z.array(blitzIssuedQuestionSchema).min(1),
});
export type BlitzStartResponse = z.infer<typeof blitzStartResponseSchema>;

export const blitzGuestStartResponseSchema = z.strictObject({
  guest_token: z.string().min(1),
  questions: z.array(blitzIssuedQuestionSchema).min(1),
});
export type BlitzGuestStartResponse = z.infer<typeof blitzGuestStartResponseSchema>;

export const blitzGuestAnswerRequestSchema = z.strictObject({
  guest_token: z.string().min(1),
  question_id: z.number().int().positive(),
  answer: z.string().min(1).max(200),
});
export type BlitzGuestAnswerRequest = z.infer<typeof blitzGuestAnswerRequestSchema>;

export const blitzGuestAnswerResponseSchema = blitzAnswerAckSchema.extend({
  guest_token: z.string().min(1),
});
export type BlitzGuestAnswerResponse = z.infer<typeof blitzGuestAnswerResponseSchema>;

export const blitzFinishResponseSchema = z.strictObject({
  run: z.strictObject({
    runId: z.string().uuid(),
    score: z.number().int().min(0),
    maxCombo: z.number().int().min(0),
    correct: z.number().int().min(0),
    wrong: z.number().int().min(0),
  }),
  progression: gameResultSummarySchema,
});
export type BlitzFinishResponse = z.infer<typeof blitzFinishResponseSchema>;

export const blitzStateResponseSchema = z.strictObject({
  runsToday: z.number().int().min(0),
  maxRunsPerDay: z.number().int().positive(),
  remainingRunsToday: z.number().int().min(0),
  weeklyBestScore: z.number().int().min(0).nullable(),
  personalBestScore: z.number().int().min(0),
  plays: z.number().int().min(0),
});
export type BlitzStateResponse = z.infer<typeof blitzStateResponseSchema>;

export const blitzProgressRowSchema = z.strictObject({
  plays: z.number().int().min(0),
  best_score: z.number().int().min(0),
});

export const blitzWeeklyBestRowSchema = z.strictObject({
  score: z.number().int().min(0),
});

export function buildBlitzStateResponse(input: {
  readonly runsToday: number;
  readonly progressRow: unknown;
  readonly weeklyBestRow: unknown;
}): BlitzStateResponse {
  const parsedProgress =
    input.progressRow === null || input.progressRow === undefined
      ? null
      : blitzProgressRowSchema.safeParse(input.progressRow);

  if (
    input.progressRow !== null &&
    input.progressRow !== undefined &&
    !parsedProgress?.success
  ) {
    throw new Error("Corrupt speed_blitz game_progress row");
  }

  const parsedWeeklyBest =
    input.weeklyBestRow === null || input.weeklyBestRow === undefined
      ? null
      : blitzWeeklyBestRowSchema.safeParse(input.weeklyBestRow);

  if (
    input.weeklyBestRow !== null &&
    input.weeklyBestRow !== undefined &&
    !parsedWeeklyBest?.success
  ) {
    throw new Error("Corrupt speed_blitz weekly best row");
  }

  const runsToday = Math.max(0, Math.trunc(input.runsToday));
  const remainingRunsToday = Math.max(0, BLITZ_MAX_RUNS_PER_DAY - runsToday);

  return blitzStateResponseSchema.parse({
    runsToday,
    maxRunsPerDay: BLITZ_MAX_RUNS_PER_DAY,
    remainingRunsToday,
    weeklyBestScore: parsedWeeklyBest?.success ? parsedWeeklyBest.data.score : null,
    personalBestScore: parsedProgress?.success ? parsedProgress.data.best_score : 0,
    plays: parsedProgress?.success ? parsedProgress.data.plays : 0,
  });
}
