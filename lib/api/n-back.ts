import { z } from "zod";

import { evaluateNBackPromotion, resolveUnlockedNBackLevel } from "@/lib/game/n-back";
import { NBACK_MAX_LEVEL, NBACK_MIN_LEVEL } from "@/lib/progression/adaptive";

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
