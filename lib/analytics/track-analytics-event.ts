"use client";

import { analyticsEventSchema, type AnalyticsEvent } from "@/lib/api/event-schemas";
import type { CivilDate } from "@/lib/game/riyadh-date";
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

export interface TrackDailyFinishedInput {
  readonly puzzleDate: CivilDate;
  readonly result: "won" | "lost";
  readonly mistakes: number;
  readonly timeMs: number;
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
 * or any property beyond the five pinned shapes — is dropped before it can
 * leave the client. Delivery itself is fire-and-forget with every failure
 * swallowed (see sendAnalyticsEvent): analytics must never delay or break
 * the interaction that fired it.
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

/** The visitor's first arrival, once per anonymous id (wired in 9.5). */
export function trackFirstVisit(options: TrackAnalyticsEventOptions = {}): void {
  dispatch({ event: "first_visit", props: {} }, options);
}

/** A daily attempt begins — the playable board mounts with a startable day. */
export function trackDailyStarted(
  puzzleDate: CivilDate,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "daily_started", props: {}, puzzleDate }, options);
}

/** The attempt reached a terminal state, with its outcome and metrics. */
export function trackDailyFinished(
  { puzzleDate, result, mistakes, timeMs }: TrackDailyFinishedInput,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch(
    { event: "daily_finished", props: { result, mistakes, timeMs }, puzzleDate },
    options,
  );
}

/** One share intent, fired before any share path can bail out. */
export function trackShareClicked(
  puzzleDate: CivilDate,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "share_clicked", props: {}, puzzleDate }, options);
}

/** One completed practice game, scored by the highest level reached. */
export function trackMatrixPlayed(
  level: number,
  options: TrackAnalyticsEventOptions = {},
): void {
  dispatch({ event: "matrix_played", props: { level } }, options);
}
