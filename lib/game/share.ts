import type { Difficulty } from "./schemas";

export type ShareDifficulty = Difficulty;

export interface DailyShareInput {
  puzzleNumber: number;
  guesses: readonly (readonly ShareDifficulty[])[];
  mistakes: number;
  timeMs: number;
  /** Display-ready final line, for example "madarik.example". */
  siteUrl: string;
}

export const DIFFICULTY_EMOJI = {
  1: "🟨",
  2: "🟩",
  3: "🟦",
  4: "🟪",
} as const satisfies Record<ShareDifficulty, string>;

function emojiForDifficulty(difficulty: ShareDifficulty): string {
  const emoji: string | undefined = DIFFICULTY_EMOJI[difficulty];

  if (emoji === undefined) {
    throw new RangeError("Difficulty must be 1, 2, 3, or 4.");
  }

  return emoji;
}

function buildEmojiRows(guesses: readonly (readonly ShareDifficulty[])[]): string[] {
  return guesses.map((guess) => guess.map(emojiForDifficulty).join(""));
}

export function buildEmojiGrid(
  guesses: readonly (readonly ShareDifficulty[])[],
): string {
  return buildEmojiRows(guesses).join("\n");
}

/** Formats elapsed milliseconds as m:ss for the share grid and the result. */
export function formatElapsedTime(timeMs: number): string {
  if (!Number.isFinite(timeMs) || timeMs < 0) {
    throw new RangeError("timeMs must be a finite, non-negative number.");
  }

  const totalSeconds = Math.floor(timeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Builds the daily result text exactly in the PRD §5.3 layout. */
export function buildDailyShareText({
  puzzleNumber,
  guesses,
  mistakes,
  timeMs,
  siteUrl,
}: DailyShareInput): string {
  return [
    `\u200Fمدارك #${puzzleNumber}`,
    ...buildEmojiRows(guesses),
    `❌ ${mistakes} | ⏱ ${formatElapsedTime(timeMs)}`,
    siteUrl,
  ].join("\n");
}
