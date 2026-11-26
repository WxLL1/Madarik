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
