import { IMPORT_DAILY_WINDOW_DAYS, type ProgressImportRequest } from "@/lib/api/import";
import { addCivilDays, type CivilDate } from "@/lib/game/riyadh-date";
import type { Phase1State } from "@/lib/store/phase1-schema";

export interface BuildImportPayloadInput {
  /** The Riyadh platform day the offer runs on; the window is anchored to it. */
  readonly today: CivilDate;
  /** The Phase 1 local snapshot from the legacy staging copy (never trusted —
   *  the API contract re-validates everything before anything reaches SQL). */
  readonly snapshot: Phase1State;
}

/**
 * Builds the one-time import request from the device's Phase 1 local data
 * (PRD §5.6): the best streak, the matrix best level/plays, and finished
 * daily records within the 90-day window — most recent first, capped at the
 * window size. An in-progress attempt is never imported (only finished days
 * are history), future-dated records are dropped, and a snapshot with nothing
 * importable produces null so no offer is ever shown for empty data.
 */
export function buildProgressImportPayload(
  input: BuildImportPayloadInput,
): ProgressImportRequest | null {
  const cutoff = addCivilDays(input.today, -(IMPORT_DAILY_WINDOW_DAYS - 1));

  const dailyRecords = Object.entries(input.snapshot.daily)
    .filter(([, record]) => record.status !== "in_progress")
    .filter(([day]) => day >= cutoff && day <= input.today)
    .sort(([left], [right]) => (left < right ? 1 : left > right ? -1 : 0))
    .slice(0, IMPORT_DAILY_WINDOW_DAYS)
    .map(([day, record]) => ({
      platform_day: day,
      outcome: record.status === "won" ? ("win" as const) : ("loss" as const),
      mistakes: record.mistakes,
      elapsed_ms: record.timeMs,
    }));

  const matrix =
    input.snapshot.matrix.plays >= 1 && input.snapshot.matrix.bestLevel >= 1
      ? {
          best_level: input.snapshot.matrix.bestLevel,
          plays: input.snapshot.matrix.plays,
        }
      : null;

  const bestStreak = input.snapshot.streak.best;

  if (bestStreak === 0 && matrix === null && dailyRecords.length === 0) {
    return null;
  }

  return {
    best_streak: bestStreak,
    matrix,
    daily_records: dailyRecords,
  };
}
