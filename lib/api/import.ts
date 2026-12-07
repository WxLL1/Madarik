import { z } from "zod";

import { MAX_DAILY_MISTAKES } from "@/lib/game/daily-connections";
import { MATRIX_MAX_LEVEL } from "@/lib/game/matrix";
import { civilDateSchema } from "@/lib/game/civil-date-schema";

/**
 * The POST /api/import contract (PRD §5.6): the one-time offer to import
 * Phase 1 local progress into a fresh account — best streak, matrix best
 * level/plays, and finished daily records within 90 days. Everything is
 * zod-validated; the server never fabricates data and awards nothing at
 * import time (xp_awarded stays 0 on the historical rows).
 */

/** Sanity bound for counts carried into SQL integer columns. */
const SQL_INT_MAX = 2_147_483_647;
export const IMPORT_MAX_MATRIX_PLAYS = 100_000;

/** PRD §5.6 caps the imported daily history at 90 days. */
export const IMPORT_DAILY_WINDOW_DAYS = 90;

const progressImportMatrixSchema = z.strictObject({
  best_level: z.number().int().min(1).max(MATRIX_MAX_LEVEL),
  plays: z.number().int().min(1).max(IMPORT_MAX_MATRIX_PLAYS),
});

const progressImportRecordSchema = z.strictObject({
  platform_day: civilDateSchema,
  outcome: z.enum(["win", "loss"]),
  mistakes: z.number().int().min(0).max(MAX_DAILY_MISTAKES),
  elapsed_ms: z.number().int().min(0).nullable(),
});

export const progressImportRequestSchema = z
  .strictObject({
    best_streak: z.number().int().min(0).max(SQL_INT_MAX),
    matrix: progressImportMatrixSchema.nullable(),
    daily_records: z.array(progressImportRecordSchema).max(IMPORT_DAILY_WINDOW_DAYS),
  })
  .superRefine((request, context) => {
    const days = new Set<string>();
    request.daily_records.forEach((record, index) => {
      if (days.has(record.platform_day)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate daily record for ${record.platform_day}`,
          path: ["daily_records", index, "platform_day"],
        });
      }
      days.add(record.platform_day);
    });
  });
export type ProgressImportRequest = z.infer<typeof progressImportRequestSchema>;

/** What the import_local_progress SQL function returns. */
export const progressImportSummarySchema = z.strictObject({
  imported_days: z.number().int().min(0),
  matrix_imported: z.boolean(),
  streak: z.strictObject({
    current: z.number().int().min(0),
    best: z.number().int().min(0),
  }),
});
export type ProgressImportSummary = z.infer<typeof progressImportSummarySchema>;
