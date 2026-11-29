import type { MeResponse } from "@/lib/api/me";

/**
 * PRD §5.6: the one-time import targets an account with no progress at all —
 * no XP, no streak, no per-game progress rows, and no achievement unlocks.
 * A fresh account answers /api/me with honest zeros, so any nonzero value
 * means the account has engaged and nothing may be imported into it.
 */
export function hasServerProgress(me: MeResponse): boolean {
  return (
    me.xp.total > 0 ||
    me.xp.today > 0 ||
    me.streak.current > 0 ||
    me.streak.best > 0 ||
    me.progress.length > 0 ||
    me.achievements.some((achievement) => achievement.unlockedAt !== null)
  );
}
