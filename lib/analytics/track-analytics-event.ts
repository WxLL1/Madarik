"use client";

import {
  analyticsEventSchema,
  type AnalyticsEvent,
  type AnalyticsShareTarget,
  type AuthCtaSurface,
} from "@/lib/api/event-schemas";
import type { DuelComparisonResult } from "@/lib/game/friend-challenge";
import type { DailyStageDifficulty, DailyStageGame } from "@/lib/game/daily-constants";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { GameKey } from "@/lib/progression/daily-challenges";
import { useMadarikStore } from "@/lib/store/madarik-store";

import { sendAnalyticsEvent } from "./send-analytics-event";

export interface TrackAnalyticsEventOptions {
  /**
   * Defaults to the persisted store's anonymous identifier — the only
   * identifier analytics ever carries (PRD §5.5). Injectable for tests.
   */
  readonly getAnonId?: () => string;
  /** Forwarded to the sender; injectable for tests. */
  readonly fetchImplementation?: typeof fetch;
}

export interface TrackFirstVisitOptions extends TrackAnalyticsEventOptions {
  readonly utmSource?: string;
}

export interface TrackDailyFinishedInput {
  readonly puzzleDate: CivilDate;
  readonly result: "won" | "lost";
  readonly mistakes: number;
  readonly timeMs: number;
}

export interface TrackGameStartedInput {
  readonly game: GameKey;
  readonly signedIn: boolean;
  readonly mode?: string;
  readonly puzzleDate?: CivilDate;
}

export interface TrackGameFinishedInput {
  readonly game: GameKey;
  readonly signedIn: boolean;
  readonly result: "won" | "lost" | "completed";
  readonly mistakes?: number;
  readonly stagesPassed?: number;
  readonly timeMs?: number;
  readonly score?: number;
  readonly mode?: string;
  readonly puzzleDate?: CivilDate;
}

export interface TrackDailyStageCompletedInput {
  readonly puzzleDate: CivilDate;
  readonly stageIndex: number;
  readonly game: DailyStageGame;
  readonly difficulty: DailyStageDifficulty;
  readonly passed: boolean;
  readonly mistakes: number;
  readonly timeMs: number;
  readonly signedIn: boolean;
}

export interface TrackDailyStageSkippedInput {
  readonly puzzleDate: CivilDate;
  readonly stageIndex: number;
  readonly game: DailyStageGame;
  readonly difficulty: DailyStageDifficulty;
  readonly mistakes: number;
  readonly timeMs: number;
  readonly signedIn: boolean;
}

export interface TrackDailyChallengeViewedInput {
  readonly surface: "home_strip" | "profile";
  readonly status: "pending" | "done" | "guest";
  readonly signedIn: boolean;
  readonly puzzleDate?: CivilDate;
}

export interface TrackShareClickedOptions extends TrackAnalyticsEventOptions {
  readonly puzzleDate?: CivilDate;
}

export interface TrackAuthCtaClickedInput {
  readonly surface: AuthCtaSurface;
  readonly action: "signin" | "signup" | "claim_and_signin";
  readonly game?: GameKey;
}

export interface TrackPwaInstallActionInput {
  readonly action: "shown" | "install_clicked" | "accepted" | "dismissed";
  readonly platform: "chromium" | "ios_safari";
}

/** The union minus the anonymous id: the one field this layer owns and
 * attaches, so a call site can never supply an identity of its own. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;
type AnalyticsEventCandidate = DistributiveOmit<AnalyticsEvent, "anonId">;

/** The store's anonymous id, read imperatively: tracking happens in event
 * handlers, never in render, so a snapshot read is the right access. */
function defaultAnonId(): string {
  return useMadarikStore.getState().anonId;
}

/**
 * The one door every analytics event walks through. The candidate is parsed
 * against the same discriminated union the server route validates, so an
 * event that violates the shared contract — a bad id, an out-of-range value,
 * or any unexpected property — is dropped before it can leave the client.
 * Delivery itself is fire-and-forget with every failure swallowed
 * (see sendAnalyticsEvent): analytics must never delay or break the UI.
 */
function dispatch(
  candidate: AnalyticsEventCandidate,
  { getAnonId = defaultAnonId, fetchImplementation }: TrackAnalyticsEventOptions = {},
): void {
  const parsed = analyticsEventSchema.safeParse({
    ...candidate,
    anonId: getAnonId(),
  });

  if (!parsed.success) {
    return;
  }

  sendAnalyticsEvent(parsed.data, { fetchImplementation });
}

/** The visitor's first arrival, once per anonymous id, with optional utm_source. */
export function trackFirstVisit({
  utmSource,
  ...options
}: TrackFirstVisitOptions = {}): void {
  dispatch(
    {
      event: "first_visit",
      props: utmSource !== undefined ? { utm_source: utmSource } : {},
    },
    options,
  );
}

/** Legacy daily-started event preserved for backwards compatibility. */
export function trackDailyStarted(
  puzzleDate: CivilDate,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "daily_started", props: {}, puzzleDate }, options);
}

/** Legacy daily-finished event preserved for backwards compatibility. */
export function trackDailyFinished(
  { puzzleDate, result, mistakes, timeMs }: TrackDailyFinishedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    { event: "daily_finished", props: { result, mistakes, timeMs }, puzzleDate },
    options,
  );
}

/** One game start across all 8 Madarik games. */
export function trackGameStarted(
  { game, signedIn, mode, puzzleDate }: TrackGameStartedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "game_started",
      props: {
        game,
        signedIn,
        ...(mode !== undefined ? { mode } : {}),
      },
      ...(puzzleDate !== undefined ? { puzzleDate } : {}),
    },
    options,
  );
}

/** One terminal game completion across all 8 games (unclamped daily metrics). */
export function trackGameFinished(
  {
    game,
    signedIn,
    result,
    mistakes,
    stagesPassed,
    timeMs,
    score,
    mode,
    puzzleDate,
  }: TrackGameFinishedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "game_finished",
      props: {
        game,
        signedIn,
        result,
        ...(mistakes !== undefined ? { mistakes } : {}),
        ...(stagesPassed !== undefined ? { stagesPassed } : {}),
        ...(timeMs !== undefined ? { timeMs } : {}),
        ...(score !== undefined ? { score } : {}),
        ...(mode !== undefined ? { mode } : {}),
      },
      ...(puzzleDate !== undefined ? { puzzleDate } : {}),
    },
    options,
  );
}

/** One completed daily stage inside /daily. */
export function trackDailyStageCompleted(
  {
    puzzleDate,
    stageIndex,
    game,
    difficulty,
    passed,
    mistakes,
    timeMs,
    signedIn,
  }: TrackDailyStageCompletedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "daily_stage_completed",
      props: {
        stageIndex,
        game,
        difficulty,
        passed,
        mistakes,
        timeMs,
        signedIn,
      },
      puzzleDate,
    },
    options,
  );
}

/** One explicitly skipped daily stage inside /daily. */
export function trackDailyStageSkipped(
  {
    puzzleDate,
    stageIndex,
    game,
    difficulty,
    mistakes,
    timeMs,
    signedIn,
  }: TrackDailyStageSkippedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "daily_stage_skipped",
      props: {
        stageIndex,
        game,
        difficulty,
        mistakes,
        timeMs,
        signedIn,
      },
      puzzleDate,
    },
    options,
  );
}

/** Tracks viewing the daily challenge card on the home strip or profile. */
export function trackDailyChallengeViewed(
  { surface, status, signedIn, puzzleDate }: TrackDailyChallengeViewedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "daily_challenge_viewed",
      props: { surface, status, signedIn },
      ...(puzzleDate !== undefined ? { puzzleDate } : {}),
    },
    options,
  );
}

/** One share intent for a specific game (or rank milestone), before share can bail out. */
export function trackShareClicked(
  game: AnalyticsShareTarget,
  { puzzleDate, ...options }: TrackShareClickedOptions = {},
): void {
  dispatch(
    {
      event: "share_clicked",
      props: { game },
      ...(puzzleDate !== undefined ? { puzzleDate } : {}),
    },
    options,
  );
}

/** Conversion tracking for contextual auth CTAs across header, results, and locked tiers. */
export function trackAuthCtaClicked(
  { surface, action, game }: TrackAuthCtaClickedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "auth_cta_clicked",
      props: {
        surface,
        action,
        ...(game !== undefined ? { game } : {}),
      },
    },
    options,
  );
}

/** PWA install banner lifecycle tracking. */
export function trackPwaInstallAction(
  { action, platform }: TrackPwaInstallActionInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    {
      event: "pwa_install_action",
      props: { action, platform },
    },
    options,
  );
}

export type DuelAnalyticsGame =
  "speed_blitz" | "word_connections" | "sudoku" | "logic_grid";

export function trackDuelCreated(
  input: { readonly game: DuelAnalyticsGame; readonly signedIn: boolean },
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "duel_created", props: input }, options);
}

export function trackDuelOpened(
  input: { readonly game: DuelAnalyticsGame; readonly signedIn: boolean },
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "duel_opened", props: input }, options);
}

export function trackDuelCompleted(
  input: {
    readonly game: DuelAnalyticsGame;
    readonly outcome: DuelComparisonResult["winner"];
    readonly signedIn: boolean;
  },
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "duel_completed", props: input }, options);
}

export function trackLeagueCreated(options: TrackAnalyticsEventOptions = {}): void {
  dispatch({ event: "league_created", props: {} }, options);
}

export function trackLeagueJoined(options: TrackAnalyticsEventOptions = {}): void {
  dispatch({ event: "league_joined", props: {} }, options);
}

export function trackLeagueInviteShared(
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "league_invite_shared", props: {} }, options);
}

export function trackPushOptIn(
  input: {
    readonly action: "subscribed" | "updated" | "unsubscribed" | "dismissed";
    readonly surface: "profile" | "streak_prompt";
  },
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "push_opt_in", props: input }, options);
}

/** Legacy Matrix event preserved for backwards compatibility. */
export function trackMatrixPlayed(
  level: number,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "matrix_played", props: { level } }, options);
}
