import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";

/**
 * The analytics event contract, validated identically on both sides of the
 * API: the track client parses every candidate against this union before
 * sending (lib/analytics/track-analytics-event), and the events route parses
 * every request body against it before inserting (app/api/events/route).
 * strictObject everywhere means no property beyond the five pinned shapes
 * can pass — the structural no-PII guarantee (PRD §5.5).
 */

const puzzleDateSchema = z.iso.date();
const emptyPropsSchema = z.strictObject({});

const firstVisitEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("first_visit"),
  props: emptyPropsSchema,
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
    timeMs: z.number().refine(Number.isFinite, "Must be a finite number").nonnegative(),
  }),
  puzzleDate: puzzleDateSchema,
});

const shareClickedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("share_clicked"),
  props: emptyPropsSchema,
  puzzleDate: puzzleDateSchema,
});

const matrixPlayedEventSchema = z.strictObject({
  anonId: z.uuid(),
  event: z.literal("matrix_played"),
  props: z.strictObject({
    level: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  }),
});

export const analyticsEventSchema = z.discriminatedUnion("event", [
  firstVisitEventSchema,
  dailyStartedEventSchema,
  dailyFinishedEventSchema,
  shareClickedEventSchema,
  matrixPlayedEventSchema,
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
