/**
 * Dependency-free TanStack Query keys shared between server prefetchers,
 * client hooks, and cache-invalidation helpers so importing a key never pulls
 * Zod schemas or per-game API clients into unrelated bundles.
 */
export const ME_QUERY_KEY = "me" as const;
export const LEADERBOARDS_QUERY_KEY = "leaderboards" as const;
export const DAILY_PUZZLE_QUERY_KEY = "daily-puzzle" as const;
export const DAILY_STATE_QUERY_KEY = "daily-state" as const;
export const WORD_CONNECTIONS_NEXT_QUERY_KEY = "word-connections-next" as const;
export const SUDOKU_NEXT_QUERY_KEY = "sudoku-next" as const;
export const LOGIC_NEXT_QUERY_KEY = "logic-next" as const;
export const NBACK_STATE_QUERY_KEY = "nback-state" as const;
export const BLITZ_STATE_QUERY_KEY = "blitz-state" as const;
export const LEAGUES_QUERY_KEY = "leagues" as const;
export const LEAGUE_LEADERBOARD_QUERY_KEY = "league-leaderboard" as const;
export const PUSH_PREFERENCES_QUERY_KEY = "push-preferences" as const;
export const ROOTS_NEXT_QUERY_KEY = "roots-next" as const;
