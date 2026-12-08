import { z } from "zod";

import {
  LEADERBOARD_GAMES,
  leaderboardCategories,
  type LeaderboardGame,
} from "@/lib/api/leaderboard-constants";

/**
 * The GET /api/leaderboards response (PRD §5.11, §8): DB-backed top-20 rows
 * under the fixed conditions computed by the get_leaderboard SQL function.
 * Public: guests see the board with a sign-in prompt; they never appear on it.
 */

export const leaderboardGameSchema = z.enum(LEADERBOARD_GAMES);
export type { LeaderboardGame };
export { leaderboardCategories };

export const leaderboardRowSchema = z.strictObject({
  displayName: z.string().min(1),
  value: z.number(),
  achievedAt: z.string(),
});
export type LeaderboardRow = z.infer<typeof leaderboardRowSchema>;

export const leaderboardResponseSchema = z.strictObject({
  game: leaderboardGameSchema,
  category: z.string().nullable(),
  rows: z.array(leaderboardRowSchema),
});
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;

export const leaderboardQuerySchema = z.strictObject({
  game: leaderboardGameSchema,
  category: z.string().nullable().optional(),
});
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

/**
 * Resolves the category for a board request: games with fixed-condition
 * categories require one of their pinned values; the others take none.
 */
export function resolveLeaderboardCategory(
  game: LeaderboardGame,
  category: string | null | undefined,
): { ok: true; category: string | null } | { ok: false } {
  const allowed = leaderboardCategories[game];

  if (allowed === null) {
    return category === undefined || category === null
      ? { ok: true, category: null }
      : { ok: false };
  }

  if (category === undefined || category === null) {
    return { ok: false };
  }

  return allowed.includes(category) ? { ok: true, category } : { ok: false };
}

export const leaderboardSelfPositionSchema = z.strictObject({
  isInTop20: z.boolean(),
  selfRowIndex: z.number().int().min(0).max(19).nullable(),
  selfRank: z.number().int().min(1).nullable(),
  totalPlayers: z.number().int().min(0),
  gapToTop20: z.number().int().min(1).nullable(),
  selfValue: z.number().int().min(0).nullable(),
});
export type LeaderboardSelfPosition = z.infer<typeof leaderboardSelfPositionSchema>;

export const leaderboardMeResponseSchema = z.strictObject({
  boards: z.strictObject({
    speed_blitz: leaderboardSelfPositionSchema,
    weekly_xp: leaderboardSelfPositionSchema,
    xp: leaderboardSelfPositionSchema,
  }),
});
export type LeaderboardMeResponse = z.infer<typeof leaderboardMeResponseSchema>;
