import { z } from "zod";

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** An ISO calendar date in YYYY-MM-DD form, without a time or timezone. */
export type CivilDate = string;

/**
 * The zod contract for any persisted or transmitted civil date (store schema,
 * API contracts): the string shape plus a real calendar date, validated through
 * the same parser the date helpers use.
 */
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

function parseCivilDate(value: CivilDate): Date {
  if (typeof value !== "string") {
    throw new TypeError("Civil date must be a YYYY-MM-DD string.");
  }

  const match = CIVIL_DATE_PATTERN.exec(value);
  if (!match) {
    throw new RangeError("Civil date must use YYYY-MM-DD format.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const result = new Date(0);
  result.setUTCFullYear(year, month - 1, day);

  if (
    result.getUTCFullYear() !== year ||
    result.getUTCMonth() !== month - 1 ||
    result.getUTCDate() !== day
  ) {
    throw new RangeError("Civil date is not a valid calendar date.");
  }

  return result;
}

function formatUtcCivilDate(value: Date): CivilDate {
  const year = value.getUTCFullYear();
  if (!Number.isFinite(value.getTime()) || year < 0 || year > 9999) {
    throw new RangeError("Civil date is outside the supported YYYY-MM-DD range.");
  }

  const yearText = String(year).padStart(4, "0");
  const monthText = String(value.getUTCMonth() + 1).padStart(2, "0");
  const dayText = String(value.getUTCDate()).padStart(2, "0");
  return `${yearText}-${monthText}-${dayText}`;
}

/** Adds whole calendar days using UTC arithmetic, independent of the host timezone. */
export function addCivilDays(date: CivilDate, days: number): CivilDate {
  if (!Number.isSafeInteger(days)) {
    throw new RangeError("Calendar-day offset must be a safe integer.");
  }

  const result = new Date(parseCivilDate(date).getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return formatUtcCivilDate(result);
}

/** Returns the current Asia/Riyadh (UTC+3) calendar date for an injected instant. */
export function getRiyadhToday(now: Date): CivilDate {
  if (!Number.isFinite(now.getTime())) {
    throw new RangeError("Current instant must be a valid Date.");
  }

  return formatUtcCivilDate(new Date(now.getTime() + RIYADH_OFFSET_MS));
}

/**
 * Returns the day of week of a civil date: 0 = Sunday … 6 = Saturday. A
 * calendar date's weekday is absolute, so this never depends on the visitor's
 * timezone — it is the Riyadh weekday behind the daily-challenge rotation
 * (PRD §5.9) and the Speed Blitz weekly window (PRD §5.11).
 */
export function getWeekday(date: CivilDate): number {
  return parseCivilDate(date).getUTCDay();
}

/**
 * Returns the one-based puzzle number. The launch date is puzzle #1; dates before
 * launch have no puzzle number and are rejected.
 */
export function getPuzzleNumber(launchDate: CivilDate, puzzleDate: CivilDate): number {
  const launchTime = parseCivilDate(launchDate).getTime();
  const puzzleTime = parseCivilDate(puzzleDate).getTime();
  const puzzleNumber = (puzzleTime - launchTime) / DAY_MS + 1;

  if (puzzleNumber < 1) {
    throw new RangeError("Puzzle date cannot be earlier than the launch date.");
  }

  return puzzleNumber;
}

/** Returns the first Asia/Riyadh midnight strictly after an injected instant. */
export function getNextRiyadhMidnight(now: Date): Date {
  const tomorrow = addCivilDays(getRiyadhToday(now), 1);
  return new Date(parseCivilDate(tomorrow).getTime() - RIYADH_OFFSET_MS);
}

/**
 * Returns the UTC instant of a Riyadh civil date's midnight (UTC+3, no DST).
 * Used to bound platform-day queries such as the Speed Blitz daily run cap.
 */
export function getRiyadhMidnight(date: CivilDate): Date {
  return new Date(parseCivilDate(date).getTime() - RIYADH_OFFSET_MS);
}
