import { getNextRiyadhMidnight } from "@/lib/game/riyadh-date";

/**
 * Formats the time remaining until the next puzzle as HH:MM:SS with Western
 * digits. A remaining time that already passed (a just-crossed midnight before
 * the rollover prompt of M6.9) clamps to zero instead of going negative.
 */
export function formatCountdown(remainingMs: number): string {
  if (!Number.isFinite(remainingMs)) {
    throw new RangeError("Remaining time must be a finite number.");
  }

  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Formats the next Riyadh midnight instant (`00:00` Asia/Riyadh) in the user's
 * stored IANA timezone using Western 24-hour digits (`HH:MM`), falling back to
 * `Asia/Riyadh` if an unrecognized timezone string is encountered.
 */
export function formatLocalizedRiyadhMidnight(
  now: Date,
  timezone: string | null | undefined,
): string {
  const target = getNextRiyadhMidnight(now);
  const candidate =
    timezone && timezone.trim().length > 0 ? timezone.trim() : "Asia/Riyadh";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: candidate,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(target);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Riyadh",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(target);
  }
}
