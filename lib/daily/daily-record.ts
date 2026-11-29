import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { difficultySchema } from "@/lib/game/schemas";

/**
 * The daily attempt record (PRD §5.1): the facts every surface renders and
 * the server stores with the result — status, guesses, mistakes, time. A
 * shared contract for the session attempt (memory), the server's stored
 * result, and the restore draft; never a persisted localStorage shape (P3.3:
 * the store persists nothing but the anonymous ID).
 */
export const dailyRecordSchema = z.strictObject({
  status: z.enum(["in_progress", "won", "lost"]),
  guesses: z.array(z.array(difficultySchema).length(4)),
  mistakes: z.number().int().nonnegative().max(MAX_DAILY_MISTAKES),
  timeMs: z.number().refine(Number.isFinite, "Must be a finite number").nonnegative(),
});

export type DailyRecord = z.infer<typeof dailyRecordSchema>;
