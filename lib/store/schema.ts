import { z } from "zod";

import { anonIdSchema } from "./anon-id";

/**
 * The persisted store (PRD §6, schema version 2): the anonymous analytics ID
 * only. Progress, streaks, and scores are never persisted — the database and
 * authenticated accounts are their source of truth, guests hold them in
 * memory only, and the one-time import reads Phase 1 data from its legacy
 * staging copy (lib/progress-import/legacy-phase1-snapshot) instead.
 */
export const MADARIK_STATE_VERSION = 2;

export const madarikStateSchema = z.strictObject({
  v: z.literal(MADARIK_STATE_VERSION),
  anonId: anonIdSchema,
});

export type MadarikPersistedState = z.infer<typeof madarikStateSchema>;

export function createInitialMadarikState(anonId: string): MadarikPersistedState {
  return madarikStateSchema.parse({ v: MADARIK_STATE_VERSION, anonId });
}
