import { z } from "zod";

import { DAILY_STAGE_COUNT, dailyStageOutcomeSchema } from "@/lib/game/daily-bundle";

/**
 * In-memory and post-finish snapshot of one 6-stage daily puzzle run.
 * When `status === "in_progress"`, `completedStages.length === currentStageIndex`
 * (0..5); when terminal (`"won" | "lost"`), `completedStages` has all 6 stages.
 */
export const dailyRecordSchema = z.strictObject({
  status: z.enum(["in_progress", "won", "lost"]),
  currentStageIndex: z
    .number()
    .int()
    .min(0)
    .max(DAILY_STAGE_COUNT - 1),
  completedStages: z.array(dailyStageOutcomeSchema).max(DAILY_STAGE_COUNT),
  totalMistakes: z.number().int().min(0).max(1_200),
  timeMs: z.number().int().min(0).max(3_600_000),
});

export type DailyRecord = z.infer<typeof dailyRecordSchema>;
