import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { civilDateSchema } from "@/lib/game/civil-date-schema";
import { difficultySchema } from "@/lib/game/schemas";
import { anonIdSchema } from "./anon-id";

/**
 * The Phase 1 (schema version 1) persisted shape, kept after P3.3 emptied the
 * live store. The store itself persists only the anonymous identity (PRD §6),
 * but the one-time import (PRD §5.6) still reads a device's Phase 1 data —
 * through the legacy staging copy the store factory preserves — so the exact
 * old contract lives here, validated with the same strictness the v1 store
 * used. Nothing in this module feeds gameplay.
 */

export const PHASE1_STATE_VERSION = 1 as const;

const nonNegativeSafeIntegerSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER);

export const phase1StreakStateSchema = z
  .strictObject({
    current: nonNegativeSafeIntegerSchema,
    best: nonNegativeSafeIntegerSchema,
    lastDate: civilDateSchema.nullable(),
  })
  .refine((streak) => streak.best >= streak.current, {
    message: "Best streak cannot be smaller than the current streak",
    path: ["best"],
  });

export const phase1DailyRecordSchema = z.strictObject({
  status: z.enum(["in_progress", "won", "lost"]),
  guesses: z.array(z.array(difficultySchema).length(4)),
  mistakes: nonNegativeSafeIntegerSchema.max(MAX_DAILY_MISTAKES),
  timeMs: z.number().refine(Number.isFinite, "Must be a finite number").nonnegative(),
});

export const phase1MatrixStateSchema = z.strictObject({
  bestLevel: nonNegativeSafeIntegerSchema,
  plays: nonNegativeSafeIntegerSchema,
});

export const phase1StateSchema = z.strictObject({
  v: z.literal(PHASE1_STATE_VERSION),
  anonId: anonIdSchema,
  streak: phase1StreakStateSchema,
  daily: z.record(civilDateSchema, phase1DailyRecordSchema),
  matrix: phase1MatrixStateSchema,
});

export type Phase1State = z.infer<typeof phase1StateSchema>;
export type Phase1DailyRecord = z.infer<typeof phase1DailyRecordSchema>;
