export const LEADERBOARD_GAMES = ["speed_blitz", "xp"] as const;

export type LeaderboardGame = (typeof LEADERBOARD_GAMES)[number];

/** The fixed-condition categories per game (PRD §5.11). */
export const leaderboardCategories: Readonly<
  Record<LeaderboardGame, readonly string[] | null>
> = {
  speed_blitz: null,
  xp: null,
};
