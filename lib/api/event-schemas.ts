import { z } from "zod";

import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_DIFFICULTIES,
  DAILY_STAGE_GAMES,
} from "@/lib/game/daily-constants";
import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { GAME_KEYS } from "@/lib/progression/daily-challenges";

/**
 * The analytics event contract, validated identically on both sides of the
 * API: the track client parses every candidate against this union before
 * sending (lib/analytics/track-analytics-event), and the events route parses
 * every request body against it before inserting (app/api/events/route).
 * strictObject everywhere means no unexpected property can pass — the
 * structural no-PII guarantee (PRD §5.5).
 */

const puzzleDateSchema = z.iso.date();
const emptyPropsSchema = z.strictObject({});
const finiteNonNegativeNumberSchema = z
  .number()
  .refine(Number.isFinite, "Must be a finite number")
  .nonnegative();
const analyticsGameSchema = z.enum(GAME_KEYS);
const analyticsShareTargetSchema = z.enum([...GAME_KEYS, "profile_rank"] as const);
const dailyStageGameSchema = z.enum(DAILY_STAGE_GAMES);
const dailyStageDifficultySchema = z.enum(DAILY_STAGE_DIFFICULTIES);
const gameModeSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[a-zA-Z0-9._-]+$/);
export const utmSourceSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9._-]+$/);

const firstVisitEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("first_visit"),
  props: z.strictObject({
    utm_source: utmSourceSchema.optional(),
  }),
});

const dailyStartedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_started"),
  props: emptyPropsSchema,
  puzzleDate: puzzleDateSchema,
});

const dailyFinishedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_finished"),
  props: z.strictObject({
    result: z.enum(["won", "lost"]),
    mistakes: z.number().int().nonnegative().max(MAX_DAILY_MISTAKES),
    timeMs: finiteNonNegativeNumberSchema,
  }),
  puzzleDate: puzzleDateSchema,
});

const shareClickedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("share_clicked"),
  props: z.strictObject({
    game: analyticsShareTargetSchema.optional(),
  }),
  puzzleDate: puzzleDateSchema.optional(),
});

const matrixPlayedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("matrix_played"),
  props: z.strictObject({
    level: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  }),
});

const gameStartedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("game_started"),
  props: z.strictObject({
    game: analyticsGameSchema,
    signedIn: z.boolean(),
    mode: gameModeSchema.optional(),
  }),
  puzzleDate: puzzleDateSchema.optional(),
});

const gameFinishedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("game_finished"),
  props: z.strictObject({
    game: analyticsGameSchema,
    signedIn: z.boolean(),
    result: z.enum(["won", "lost", "completed"]),
    mistakes: z.number().int().nonnegative().max(10_000).optional(),
    stagesPassed: z.number().int().nonnegative().max(DAILY_STAGE_COUNT).optional(),
    timeMs: finiteNonNegativeNumberSchema.optional(),
    score: z.number().int().nonnegative().max(1_000_000).optional(),
    mode: gameModeSchema.optional(),
  }),
  puzzleDate: puzzleDateSchema.optional(),
});

const dailyStageCompletedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_stage_completed"),
  props: z.strictObject({
    stageIndex: z
      .number()
      .int()
      .nonnegative()
      .max(DAILY_STAGE_COUNT - 1),
    game: dailyStageGameSchema,
    difficulty: dailyStageDifficultySchema,
    passed: z.boolean(),
    mistakes: z.number().int().nonnegative().max(10_000),
    timeMs: finiteNonNegativeNumberSchema,
    signedIn: z.boolean(),
  }),
  puzzleDate: puzzleDateSchema,
});

const dailyStageSkippedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_stage_skipped"),
  props: z.strictObject({
    stageIndex: z
      .number()
      .int()
      .nonnegative()
      .max(DAILY_STAGE_COUNT - 1),
    game: dailyStageGameSchema,
    difficulty: dailyStageDifficultySchema,
    mistakes: z.number().int().nonnegative().max(10_000),
    timeMs: finiteNonNegativeNumberSchema,
    signedIn: z.boolean(),
  }),
  puzzleDate: puzzleDateSchema,
});

const dailyChallengeViewedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("daily_challenge_viewed"),
  props: z.strictObject({
    surface: z.enum(["home_strip", "profile"]),
    status: z.enum(["pending", "done", "guest"]),
    signedIn: z.boolean(),
  }),
  puzzleDate: puzzleDateSchema.optional(),
});

export const authCtaSurfaceSchema = z.enum([
  "header_signin",
  "header_signup",
  "result_guest_prompt",
  "locked_tier_sudoku",
  "locked_tier_nback",
  "home_strip",
  "leaderboard_prompt",
]);

const authCtaClickedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("auth_cta_clicked"),
  props: z.strictObject({
    surface: authCtaSurfaceSchema,
    action: z.enum(["signin", "signup", "claim_and_signin"]),
    game: analyticsGameSchema.optional(),
  }),
});

const pwaInstallActionEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("pwa_install_action"),
  props: z.strictObject({
    action: z.enum(["shown", "install_clicked", "accepted", "dismissed"]),
    platform: z.enum(["chromium", "ios_safari"]),
  }),
});

const duelGameSchema = z.enum([
  "speed_blitz",
  "word_connections",
  "sudoku",
  "logic_grid",
]);

const duelCreatedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("duel_created"),
  props: z.strictObject({
    game: duelGameSchema,
    signedIn: z.boolean(),
  }),
});

const duelOpenedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("duel_opened"),
  props: z.strictObject({
    game: duelGameSchema,
    signedIn: z.boolean(),
  }),
});

const duelCompletedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("duel_completed"),
  props: z.strictObject({
    game: duelGameSchema,
    outcome: z.enum(["challenger", "creator", "tie"]),
    signedIn: z.boolean(),
  }),
});

const leagueCreatedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("league_created"),
  props: emptyPropsSchema,
});

const leagueJoinedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("league_joined"),
  props: emptyPropsSchema,
});

const leagueInviteSharedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("league_invite_shared"),
  props: emptyPropsSchema,
});

const pushOptInEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("push_opt_in"),
  props: z.strictObject({
    action: z.enum(["subscribed", "updated", "unsubscribed", "dismissed"]),
    surface: z.enum(["profile", "streak_prompt"]),
  }),
});

export const analyticsEventSchema = z.discriminatedUnion("event", [
  firstVisitEventSchema,
  dailyStartedEventSchema,
  dailyFinishedEventSchema,
  shareClickedEventSchema,
  matrixPlayedEventSchema,
  gameStartedEventSchema,
  gameFinishedEventSchema,
  dailyStageCompletedEventSchema,
  dailyStageSkippedEventSchema,
  dailyChallengeViewedEventSchema,
  authCtaClickedEventSchema,
  pwaInstallActionEventSchema,
  duelCreatedEventSchema,
  duelOpenedEventSchema,
  duelCompletedEventSchema,
  leagueCreatedEventSchema,
  leagueJoinedEventSchema,
  leagueInviteSharedEventSchema,
  pushOptInEventSchema,
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type AnalyticsShareTarget = z.infer<typeof analyticsShareTargetSchema>;
export type AuthCtaSurface = z.infer<typeof authCtaSurfaceSchema>;
