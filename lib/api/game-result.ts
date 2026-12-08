import { z } from "zod";

/**
 * The summary jsonb the atomic record_game_result SQL function returns (P2.2)
 * — the shared response contract of every game finish route and their clients.
 */
export const gameResultSummarySchema = z.strictObject({
  result_id: z.number(),
  base_xp: z.number(),
  xp_awarded: z.number(),
  total_xp: z.number(),
  streak: z.strictObject({ current: z.number(), best: z.number() }),
  new_milestones: z.array(z.number()),
  challenge_credited: z.boolean(),
  new_achievements: z.array(z.string()),
  freezes_available: z.number().int().min(0).max(2).optional(),
  freeze_used: z.boolean().optional(),
});
export type GameResultSummary = z.infer<typeof gameResultSummarySchema>;
