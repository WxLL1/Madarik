import { z } from "zod";

/**
 * The GET /api/leaderboards response (PRD §5.11, §8): DB-backed top-20 rows
 * under the fixed conditions computed by the get_leaderboard SQL function.
 * Public: guests see the board with a sign-in prompt; they never appear on it.
 */

export const leaderboardGameSchema = z.enum([
  "matrix",
  "reverse_recall",
  "speed_blitz",
  "n_back",
  "sudoku",
  "logic_grid",
]);
export type LeaderboardGame = z.infer<typeof leaderboardGameSchema>;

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

/** The fixed-condition categories per game (PRD §5.11). */
export const leaderboardCategories: Readonly<
  Record<LeaderboardGame, readonly string[] | null>
> = {
  matrix: null,
  reverse_recall: null,
  speed_blitz: null,
  n_back: ["2", "3"],
  sudoku: ["4", "6", "9"],
  logic_grid: ["3", "4"],
};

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
