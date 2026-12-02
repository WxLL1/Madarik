import { z } from "zod";

import {
  calculateNBackAccuracy,
  evaluateNBackPromotion,
  resolveUnlockedNBackLevel,
} from "@/lib/game/n-back";
import {
  NBACK_MAX_LEVEL,
  NBACK_MIN_LEVEL,
  NBACK_PROMOTION_ACCURACY,
} from "@/lib/progression/adaptive";

/**
 * The GET /api/games/n-back/state response (PRD §5.14, §8): the signed-in
 * player's unlocked N-Back ceiling (2 or 3), cumulative qualifying 2-Back
 * sessions (>= 80% accuracy), remaining sessions to unlock 3-Back, total plays,
 * and best recorded accuracy score.
 */
export const nBackStateResponseSchema = z.strictObject({
  unlockedLevel: z.union([z.literal(NBACK_MIN_LEVEL), z.literal(NBACK_MAX_LEVEL)]),
  qualifyingTwoBackSessions: z.number().int().min(0),
  sessionsRemainingToPromote: z.number().int().min(0),
  plays: z.number().int().min(0),
  bestScore: z.number().int().min(0).max(100),
});
export type NBackStateResponse = z.infer<typeof nBackStateResponseSchema>;

export const nBackProgressRowSchema = z.strictObject({
  plays: z.number().int().min(0),
  best_score: z.number().int().min(0),
  unlocked: z.unknown(),
});
export type NBackProgressRow = z.infer<typeof nBackProgressRowSchema>;

const nBackResultRowSchema = z.object({
  payload: z.unknown(),
});

const nBackStoredAccuracySchema = z.object({
  accuracy: z.coerce.number().finite().min(0).max(100),
});

const nBackStoredCountersSchema = z
  .object({
    correct: z.number().int().min(0),
    decisions: z.number().int().min(1),
  })
  .refine((data) => data.correct <= data.decisions);

function extractResultAccuracy(payload: unknown): number | null {
  const withAccuracy = nBackStoredAccuracySchema.safeParse(payload);
  if (withAccuracy.success) {
    return withAccuracy.data.accuracy;
  }

  const withCounters = nBackStoredCountersSchema.safeParse(payload);
  if (withCounters.success) {
    return calculateNBackAccuracy(
      withCounters.data.correct,
      withCounters.data.decisions,
    );
  }

  return null;
}

/**
 * Builds the /api/games/n-back/state response from `game_progress` and
 * `game_results` (mode = '2'). Missing rows represent a fresh account (2-Back
 * unlocked, 3 qualifying sessions remaining, 0 plays/best).
 */
export function buildNBackStateResponse(input: {
  readonly progressRow: unknown;
  readonly twoBackRows: readonly unknown[];
}): NBackStateResponse {
  const parsedProgress =
    input.progressRow === null || input.progressRow === undefined
      ? null
      : nBackProgressRowSchema.safeParse(input.progressRow);

  if (
    input.progressRow !== null &&
    input.progressRow !== undefined &&
    !parsedProgress?.success
  ) {
    throw new Error("Corrupt N-Back game_progress row");
  }

  const progress = parsedProgress?.success ? parsedProgress.data : null;
  const currentUnlockedLevel = resolveUnlockedNBackLevel(progress?.unlocked);

  let qualifyingTwoBackSessions = 0;
  for (const row of input.twoBackRows) {
    const parsedRow = nBackResultRowSchema.safeParse(row);
    if (!parsedRow.success) {
      continue;
    }

    const accuracy = extractResultAccuracy(parsedRow.data.payload);
    if (accuracy !== null && accuracy >= NBACK_PROMOTION_ACCURACY) {
      qualifyingTwoBackSessions += 1;
    }
  }

  const promotion = evaluateNBackPromotion({
    currentUnlockedLevel,
    qualifyingTwoBackSessions,
  });

  return nBackStateResponseSchema.parse({
    unlockedLevel: currentUnlockedLevel,
    qualifyingTwoBackSessions,
    sessionsRemainingToPromote: promotion.sessionsRemainingToPromote,
    plays: progress?.plays ?? 0,
    bestScore: Math.min(100, progress?.best_score ?? 0),
  });
}

const nBackStateRpcSchema = z.strictObject({
  progress_row: nBackProgressRowSchema.nullable(),
  qualifying_two_back_sessions: z.number().int().min(0),
});

/** Builds the /api/games/n-back/state response from the `get_nback_state` RPC payload. */
export function buildNBackStateFromRpc(raw: unknown): NBackStateResponse | null {
  const parsed = nBackStateRpcSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  const progress = parsed.data.progress_row;
  const currentUnlockedLevel = resolveUnlockedNBackLevel(progress?.unlocked);
  const qualifyingTwoBackSessions = parsed.data.qualifying_two_back_sessions;
  const promotion = evaluateNBackPromotion({
    currentUnlockedLevel,
    qualifyingTwoBackSessions,
  });

  return nBackStateResponseSchema.parse({
    unlockedLevel: currentUnlockedLevel,
    qualifyingTwoBackSessions,
    sessionsRemainingToPromote: promotion.sessionsRemainingToPromote,
    plays: progress?.plays ?? 0,
    bestScore: Math.min(100, progress?.best_score ?? 0),
  });
}
