import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { civilDateSchema, type CivilDate } from "@/lib/game/riyadh-date";

import { dailyDraftSchema, dailyGuessRowSchema } from "./game-payloads";

/**
 * The GET /api/games/daily/state response (PRD §5.1): today's stored daily
 * result — status, guesses, mistakes, time — and today's in-progress draft,
 * both read from the database for signed-in users. `day` is the server's own
 * Asia/Riyadh date; a draft whose day is not today is never returned.
 */
export const dailyStateResponseSchema = z.strictObject({
  day: civilDateSchema,
  result: z
    .strictObject({
      outcome: z.enum(["win", "loss"]),
      mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
      elapsedMs: z.number().int().min(0).nullable(),
      guesses: z.array(dailyGuessRowSchema),
    })
    .nullable(),
  draft: dailyDraftSchema.nullable(),
});
export type DailyStateResponse = z.infer<typeof dailyStateResponseSchema>;

/** The stored result row's payload jsonb: the finish contract's facts. */
export const dailyResultRowPayloadSchema = z.strictObject({
  outcome: z.enum(["win", "loss"]),
  mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
  elapsed_ms: z.number().int().min(0).nullish(),
  guesses: z
    .array(dailyGuessRowSchema)
    .max(2 * MAX_DAILY_MISTAKES)
    .optional(),
});
export type DailyResultRowPayload = z.infer<typeof dailyResultRowPayloadSchema>;

/** The draft row's jsonb carries the same contract as the draft request
 *  (zod 4 refinements live on the schema itself). */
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
    /* A stored result the contract cannot read is a server fault, never a
     * guest-facing "fresh day": degrading to null would let a replayed
     * finish bounce off DAILY_RESULT_EXISTS forever. */
    throw new Error("Corrupt stored daily result payload");
  }

  return {
    outcome: parsed.data.outcome,
    mistakes: parsed.data.mistakes,
    elapsedMs: parsed.data.elapsed_ms ?? null,
    guesses: parsed.data.guesses ?? [],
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

  return { mistakes: parsed.data.mistakes, guesses: parsed.data.guesses };
}

/**
 * Builds the GET /api/games/daily/state response. The draft row is returned
 * only when it belongs to the server's own Riyadh day — a stale day's draft
 * is discarded, because the attempt it held ended at the midnight boundary.
 */
export function buildDailyStateResponse(input: {
  today: CivilDate;
  resultRow: { payload: unknown } | null;
  draftRow: { platform_day: string; draft: unknown } | null;
}): DailyStateResponse {
  return dailyStateResponseSchema.parse({
    day: input.today,
    result: parseDailyResultPayload(input.resultRow?.payload ?? null),
    draft:
      input.draftRow !== null && input.draftRow.platform_day === input.today
        ? parseDailyDraftPayload(input.draftRow.draft)
        : null,
  });
}
