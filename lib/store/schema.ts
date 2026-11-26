import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { addCivilDays } from "@/lib/game/riyadh-date";
import { difficultySchema } from "@/lib/game/schemas";
import { anonIdSchema } from "./anon-id";

export const MADARIK_STATE_VERSION = 1;

const nonNegativeSafeIntegerSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER);

export const civilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must use YYYY-MM-DD format")
  .refine((value) => {
    try {
      addCivilDays(value, 0);
      return true;
    } catch {
      return false;
    }
  }, "Must be a valid calendar date");

export const streakStateSchema = z
  .strictObject({
    current: nonNegativeSafeIntegerSchema,
    best: nonNegativeSafeIntegerSchema,
    lastDate: civilDateSchema.nullable(),
  })
  .refine((streak) => streak.best >= streak.current, {
    message: "Best streak cannot be smaller than the current streak",
    path: ["best"],
  });

export const dailyRecordSchema = z.strictObject({
  status: z.enum(["in_progress", "won", "lost"]),
  guesses: z.array(z.array(difficultySchema).length(4)),
  mistakes: nonNegativeSafeIntegerSchema.max(MAX_DAILY_MISTAKES),
  timeMs: z.number().refine(Number.isFinite, "Must be a finite number").nonnegative(),
});

export const matrixStateSchema = z.strictObject({
  bestLevel: nonNegativeSafeIntegerSchema,
  plays: nonNegativeSafeIntegerSchema,
});

export const madarikStateSchema = z.strictObject({
  v: z.literal(MADARIK_STATE_VERSION),
  anonId: anonIdSchema,
  streak: streakStateSchema,
  daily: z.record(civilDateSchema, dailyRecordSchema),
  matrix: matrixStateSchema,
});

export type MadarikPersistedState = z.infer<typeof madarikStateSchema>;
export type MadarikDailyRecord = z.infer<typeof dailyRecordSchema>;
export type MadarikStreakState = z.infer<typeof streakStateSchema>;
export type MadarikMatrixState = z.infer<typeof matrixStateSchema>;

export function createInitialMadarikState(anonId: string): MadarikPersistedState {
  return madarikStateSchema.parse({
    v: MADARIK_STATE_VERSION,
    anonId,
    streak: { current: 0, best: 0, lastDate: null },
    daily: {},
    matrix: { bestLevel: 0, plays: 0 },
  });
}
