import { z } from "zod";

import { DAILY_STAGE_COUNT, dailyStageSummarySchema } from "@/lib/game/daily-bundle";
import { civilDateSchema } from "@/lib/game/civil-date-schema";
import type { CivilDate } from "@/lib/game/riyadh-date";

import { dailyDraftSchema } from "./game-payloads";

/**
 * The GET /api/games/daily/state response: today's stored 6-stage daily_puzzle
 * result and today's stage-by-stage draft, read from the database for signed-in
 * users. `day` is the server's Asia/Riyadh date.
 */
export const dailyStateResponseSchema = z.strictObject({
  day: civilDateSchema,
  result: z
    .strictObject({
      outcome: z.enum(["win", "loss"]),
      stagesPassed: z.number().int().min(0).max(DAILY_STAGE_COUNT),
      totalMistakes: z.number().int().min(0).max(1_200),
      elapsedMs: z.number().int().min(0).nullable(),
      stages: z.array(dailyStageSummarySchema).length(DAILY_STAGE_COUNT),
    })
    .nullable(),
  draft: dailyDraftSchema.nullable(),
  session_token: z.string().min(1).nullable().optional(),
});
export type DailyStateResponse = z.infer<typeof dailyStateResponseSchema>;

/** The stored game_results payload jsonb for game = 'daily_puzzle'. */
export const dailyResultRowPayloadSchema = z.strictObject({
  outcome: z.enum(["win", "loss"]),
  stages_passed: z.number().int().min(0).max(DAILY_STAGE_COUNT),
  total_mistakes: z.number().int().min(0).max(1_200),
  elapsed_ms: z.number().int().min(0).max(3_600_000).nullish(),
  stages: z.array(dailyStageSummarySchema).length(DAILY_STAGE_COUNT),
});
export type DailyResultRowPayload = z.infer<typeof dailyResultRowPayloadSchema>;

/** The draft row's jsonb carries the same contract as the draft request. */
export const dailyDraftRowPayloadSchema = dailyDraftSchema;
export type DailyDraftRowPayload = z.infer<typeof dailyDraftRowPayloadSchema>;

/** The POST /api/games/daily/draft response. */
export const dailyDraftResponseSchema = z.strictObject({
  saved: z.literal(true),
});

function parseDailyResultPayload(payload: unknown): DailyStateResponse["result"] {
  if (payload === null || payload === undefined) {
    return null;
  }

  const parsed = dailyResultRowPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Corrupt stored daily result payload");
  }

  return {
    outcome: parsed.data.outcome,
    stagesPassed: parsed.data.stages_passed,
    totalMistakes: parsed.data.total_mistakes,
    elapsedMs: parsed.data.elapsed_ms ?? null,
    stages: parsed.data.stages,
  };
}

function parseDailyDraftPayload(payload: unknown): DailyStateResponse["draft"] {
  if (payload === null || payload === undefined) {
    return null;
  }

  const parsed = dailyDraftRowPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Corrupt stored daily draft payload");
  }

  return parsed.data;
}

/**
 * Builds the GET /api/games/daily/state response. The draft row is returned
 * only when it belongs to the server's own Riyadh day.
 */
export function buildDailyStateResponse(input: {
  today: CivilDate;
  resultRow: { payload: unknown } | null;
  draftRow: { platform_day: string; draft: unknown } | null;
  sessionToken?: string | null;
}): DailyStateResponse {
  return dailyStateResponseSchema.parse({
    day: input.today,
    result: parseDailyResultPayload(input.resultRow?.payload ?? null),
    draft:
      input.draftRow !== null && input.draftRow.platform_day === input.today
        ? parseDailyDraftPayload(input.draftRow.draft)
        : null,
    ...(input.sessionToken !== undefined ? { session_token: input.sessionToken } : {}),
  });
}
