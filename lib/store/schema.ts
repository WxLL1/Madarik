import { z } from "zod";

import { anonIdSchema } from "./anon-id";

/**
 * Non-essential UI preferences persisted alongside the anonymous analytics ID
 * (PRD §6, §8, E8.4). Strictly presentation/feedback toggles — never progress,
 * scores, streaks, or account data.
 */
export const madarikPrefsSchema = z.strictObject({
  soundEnabled: z.boolean(),
  hapticsEnabled: z.boolean(),
});

export type MadarikPrefs = z.infer<typeof madarikPrefsSchema>;

export const DEFAULT_MADARIK_PREFS: MadarikPrefs = {
  soundEnabled: true,
  hapticsEnabled: true,
};

export function resolveMadarikPrefs(prefs?: MadarikPrefs): MadarikPrefs {
  if (prefs === undefined) {
    return DEFAULT_MADARIK_PREFS;
  }
  return {
    soundEnabled: prefs.soundEnabled,
    hapticsEnabled: prefs.hapticsEnabled,
  };
}

/**
 * The persisted store (PRD §6, schema version 2): the anonymous analytics ID
 * and optional non-essential UI preferences (`prefs`). Progress, streaks, and
 * scores are never persisted — the database and authenticated accounts are
 * their source of truth, guests hold them in memory only, and the one-time
 * import reads Phase 1 data from its legacy staging copy instead.
 */
export const MADARIK_STATE_VERSION = 2;

export const madarikStateSchema = z.strictObject({
  v: z.literal(MADARIK_STATE_VERSION),
  anonId: anonIdSchema,
  prefs: madarikPrefsSchema.optional(),
});

export type MadarikPersistedState = z.infer<typeof madarikStateSchema>;

export function createInitialMadarikState(
  anonId: string,
  prefs?: MadarikPrefs,
): MadarikPersistedState {
  return madarikStateSchema.parse({
    v: MADARIK_STATE_VERSION,
    anonId,
    ...(prefs !== undefined ? { prefs } : {}),
  });
}
