import { z } from "zod";

import { getRankProgress } from "@/lib/progression/ranks";
import {
  getDailyChallengesForDate,
  type DailyChallengeTarget,
} from "@/lib/progression/daily-challenges";
import { addCivilDays, type CivilDate } from "@/lib/game/riyadh-date";
import { getGameProgress } from "@/lib/api/me-progress";

/**
 * The GET /api/me response (PRD §8): profile, XP, rank, streak, per-game
 * progress, achievements, and today's daily challenge state — all built from
 * database rows through the tested pure progression modules.
 */

export const meRecentDaySchema = z.strictObject({
  day: z.string(),
  plays: z.number().int().min(0),
  xp: z.number().int().min(0),
});
export type MeRecentDay = z.infer<typeof meRecentDaySchema>;

export const meGameAverageSchema = z.strictObject({
  game: z.string(),
  plays: z.number().int().min(0),
  avgTimeMs: z.number().int().min(0).nullable(),
  avgScore: z.number().min(0).nullable(),
  avgAccuracy: z.number().min(0).max(100).nullable(),
});
export type MeGameAverage = z.infer<typeof meGameAverageSchema>;

export const meResponseSchema = z.strictObject({
  profile: z.strictObject({
    displayName: z.string().nullable(),
    timezone: z.string(),
  }),
  xp: z.strictObject({
    total: z.number().int().min(0),
    today: z.number().int().min(0),
    day: z.string().nullable(),
  }),
  rank: z.strictObject({
    level: z.number().int().min(1).max(10),
    name: z.string(),
    threshold: z.number().int().min(0),
    next: z
      .strictObject({
        level: z.number().int(),
        name: z.string(),
        threshold: z.number().int(),
      })
      .nullable(),
    xpToNext: z.number().int().nullable(),
  }),
  streak: z.strictObject({
    current: z.number().int().min(0),
    best: z.number().int().min(0),
    lastDay: z.string().nullable(),
    freezesAvailable: z.number().int().min(0).max(2).default(0),
  }),
  progress: z.array(
    z.strictObject({
      game: z.string(),
      bestLevel: z.number().int().min(0),
      bestScore: z.number().int().min(0),
      bestLength: z.number().int().min(0),
      solves: z.number().int().min(0),
      plays: z.number().int().min(0),
      unlocked: z.unknown(),
    }),
  ),
  achievements: z.array(
    z.strictObject({
      key: z.string(),
      title: z.string(),
      description: z.string(),
      unlockedAt: z.string().nullable(),
    }),
  ),
  dailyChallenge: z.strictObject({
    date: z.string(),
    game: z.string(),
    kind: z.string(),
    threshold: z.number().nullable(),
    choices: z
      .array(
        z.strictObject({
          game: z.string(),
          kind: z.string(),
          threshold: z.number().nullable(),
        }),
      )
      .min(1)
      .max(2)
      .optional(),
    status: z.enum(["pending", "done"]),
  }),
  recentDays: z.array(meRecentDaySchema).optional().default([]),
  gameAverages: z.array(meGameAverageSchema).optional().default([]),
});

export type MeResponse = z.infer<typeof meResponseSchema>;

export const meProfileRowSchema = z.strictObject({
  display_name: z.string().nullable(),
  timezone: z.string(),
});
export type MeProfileRow = z.infer<typeof meProfileRowSchema>;

export const meStatsRowSchema = z.strictObject({
  total_xp: z.number().int().min(0),
  xp_today: z.number().int().min(0),
  xp_day: z.string().nullable(),
  current_streak: z.number().int().min(0),
  best_streak: z.number().int().min(0),
  streak_last_day: z.string().nullable(),
  freezes_available: z.number().int().min(0).max(2).optional(),
});
export type MeStatsRow = z.infer<typeof meStatsRowSchema>;

export const meProgressRowSchema = z.strictObject({
  game: z.string(),
  best_level: z.number().int().min(0),
  best_score: z.number().int().min(0),
  best_length: z.number().int().min(0),
  solves: z.number().int().min(0),
  plays: z.number().int().min(0),
  unlocked: z.unknown(),
});
export type MeProgressRow = z.infer<typeof meProgressRowSchema>;

export const meAchievementCatalogRowSchema = z.strictObject({
  key: z.string(),
  title: z.string(),
  description: z.string(),
});
export type MeAchievementCatalogRow = z.infer<typeof meAchievementCatalogRowSchema>;

export const meUnlockedAchievementRowSchema = z.strictObject({
  achievement_key: z.string(),
  unlocked_at: z.string(),
});
export type MeUnlockedAchievementRow = z.infer<typeof meUnlockedAchievementRowSchema>;

export const meRecentDayRowSchema = z.strictObject({
  day: z.string(),
  plays: z.number().int().min(0),
  xp: z.number().int().min(0),
});
export type MeRecentDayRow = z.infer<typeof meRecentDayRowSchema>;

export const meGameAverageRowSchema = z.strictObject({
  game: z.string(),
  plays: z.number().int().min(0),
  avg_time_ms: z.number().int().min(0).nullable(),
  avg_score: z.number().min(0).nullable(),
  avg_accuracy: z.number().min(0).max(100).nullable(),
});
export type MeGameAverageRow = z.infer<typeof meGameAverageRowSchema>;

function serializeChallengeThreshold(target: DailyChallengeTarget): number | null {
  switch (target.kind) {
    case "session_accuracy":
      return target.minAccuracy;
    case "best_level":
      return target.minLevel;
    case "best_length":
      return target.minLength;
    case "score":
      return target.minScore;
    default:
      return null;
  }
}

/**
 * Builds the /api/me response. Missing rows mean a fresh account: zeroed
 * stats, no progress rows, no unlocks — honest empty state, never fabricated.
 */
export function buildMeResponse(input: {
  today: CivilDate;
  profile: MeProfileRow | null;
  stats: MeStatsRow | null;
  progress: MeProgressRow[];
  achievementCatalog: MeAchievementCatalogRow[];
  unlockedAchievements: MeUnlockedAchievementRow[];
  challengeCompleted: boolean;
  recentDays?: readonly MeRecentDayRow[];
  gameAverages?: readonly MeGameAverageRow[];
}): MeResponse {
  const rank = getRankProgress(input.stats?.total_xp ?? 0);
  const choices = getDailyChallengesForDate(input.today);
  const challenge = choices[0];
  const yesterday = addCivilDays(input.today, -1);
  const twoDaysAgo = addCivilDays(input.today, -2);
  const freezesAvailable = input.stats?.freezes_available ?? 0;
  // user_stats only updates on record_game_result, so project stale day
  // counters against today's Riyadh date on read instead of serving yesterday's
  // daily XP or an expired streak.
  const hasLiveStreak =
    input.stats !== null &&
    (input.stats.streak_last_day === input.today ||
      input.stats.streak_last_day === yesterday ||
      (freezesAvailable > 0 && input.stats.streak_last_day === twoDaysAgo));
  const currentStreak = hasLiveStreak ? (input.stats?.current_streak ?? 0) : 0;
  const xpToday =
    input.stats !== null && input.stats.xp_day === input.today
      ? input.stats.xp_today
      : 0;
  const unlockedAtByKey = new Map(
    input.unlockedAchievements.map((row) => [row.achievement_key, row.unlocked_at]),
  );

  const catalogByKey = new Map(input.achievementCatalog.map((row) => [row.key, row]));
  const extraKeys = [...unlockedAtByKey.keys()].filter((key) => !catalogByKey.has(key));
  const orderedKeys = [
    ...input.achievementCatalog.map((row) => row.key),
    ...extraKeys.sort(),
  ];

  const recentByDay = new Map(
    (input.recentDays ?? []).map((row) => [row.day, row]),
  );
  const recentDays: MeRecentDay[] = [];
  for (let offset = -89; offset <= 0; offset += 1) {
    const day = addCivilDays(input.today, offset);
    const match = recentByDay.get(day);
    recentDays.push({
      day,
      plays: match?.plays ?? 0,
      xp: match?.xp ?? 0,
    });
  }

  const gameAverages: MeGameAverage[] = (input.gameAverages ?? []).map((row) => ({
    game: row.game,
    plays: row.plays,
    avgTimeMs: row.avg_time_ms,
    avgScore: row.avg_score,
    avgAccuracy: row.avg_accuracy,
  }));

  return meResponseSchema.parse({
    profile: {
      displayName: input.profile?.display_name ?? null,
      timezone: input.profile?.timezone ?? "Asia/Riyadh",
    },
    xp: {
      total: input.stats?.total_xp ?? 0,
      today: xpToday,
      day: input.stats?.xp_day ?? null,
    },
    rank: {
      level: rank.level,
      name: rank.name,
      threshold: rank.threshold,
      next: rank.next,
      xpToNext: rank.xpToNext,
    },
    streak: {
      current: currentStreak,
      best: input.stats?.best_streak ?? 0,
      lastDay: input.stats?.streak_last_day ?? null,
      freezesAvailable,
    },
    progress: input.progress.map((row) => ({
      game: row.game,
      bestLevel: row.best_level,
      bestScore: row.best_score,
      bestLength: row.best_length,
      solves: row.solves,
      plays: row.plays,
      unlocked: row.unlocked,
    })),
    achievements: orderedKeys.map((key) => {
      const catalogRow = catalogByKey.get(key);
      const unlockedAt = unlockedAtByKey.get(key) ?? null;

      return {
        key,
        title: catalogRow?.title ?? key,
        description: catalogRow?.description ?? "",
        unlockedAt,
      };
    }),
    dailyChallenge: {
      date: input.today,
      game: challenge.game,
      kind: challenge.kind,
      threshold: serializeChallengeThreshold(challenge),
      choices: choices.map((choice) => ({
        game: choice.game,
        kind: choice.kind,
        threshold: serializeChallengeThreshold(choice),
      })),
      status: input.challengeCompleted ? "done" : "pending",
    },
    recentDays,
    gameAverages,
  });
}

/**
 * Returns the game_progress row for any canonical game key, or undefined before
 * /api/me loads or before the account has recorded a result for that game.
 */
export { getGameProgress };

/** The practice-game row of the me response, or undefined before it loads or
 *  before the account has ever played (PRD §5.2: the best level is stored
 *  server-side; guests read no numbers at all). */
export function getMatrixProgress(
  me: MeResponse | undefined,
): MeResponse["progress"][number] | undefined {
  return getGameProgress(me, "matrix");
}

/**
 * The reverse-recall row of the me response, or undefined before it loads or
 * before the account has ever finished a session (PRD §5.15).
 */
export function getReverseRecallProgress(
  me: MeResponse | undefined,
): MeResponse["progress"][number] | undefined {
  return getGameProgress(me, "reverse_recall");
}

/**
 * The Speed Blitz row of the me response, or undefined before it loads or
 * before the account has closed a run (PRD §5.16: personal best score is
 * preserved forever in game_progress across weekly resets).
 */
export function getSpeedBlitzProgress(
  me: MeResponse | undefined,
): MeResponse["progress"][number] | undefined {
  return getGameProgress(me, "speed_blitz");
}
