import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAME_LABELS,
  type DailyStageDifficulty,
  type DailyStageSummary,
} from "./daily-bundle";
import type { Difficulty } from "./schemas";

export type ShareDifficulty = Difficulty;

export interface WordConnectionsShareInput {
  guesses: readonly (readonly ShareDifficulty[])[];
  mistakes: number;
  timeMs: number;
  /** Display-ready final line, for example "madarik.example". */
  siteUrl: string;
}

export interface DailyBundleShareInput {
  puzzleNumber: number;
  stages: readonly Pick<DailyStageSummary, "game" | "difficulty" | "passed">[];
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

export const DAILY_STAGE_DIFFICULTY_EMOJI: Readonly<Record<DailyStageDifficulty, string>> =
  {
    easy: "🟩",
    medium: "🟨",
    hard: "🟥",
  };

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

/** Builds the shareable spoiler-free summary for the 6-stage daily puzzle. */
export function buildDailyShareText({
  puzzleNumber,
  stages,
  timeMs,
  siteUrl,
}: DailyBundleShareInput): string {
  const passedCount = stages.filter((stage) => stage.passed).length;
  const stageLines = stages.map(
    (stage) =>
      `${DAILY_STAGE_DIFFICULTY_EMOJI[stage.difficulty]} ${DAILY_STAGE_GAME_LABELS[stage.game]} ${stage.passed ? "✅" : "❌"}`,
  );

  return [
    `\u200Fمدارك #${puzzleNumber} — ${passedCount}/${DAILY_STAGE_COUNT}`,
    ...stageLines,
    `⏱ ${formatElapsedTime(timeMs)}`,
    siteUrl,
  ].join("\n");
}

/** Builds the spoiler-free share grid for standalone Word Connections runs. */
export function buildWordConnectionsShareText({
  guesses,
  mistakes,
  timeMs,
  siteUrl,
}: WordConnectionsShareInput): string {
  return [
    "\u200Fمدارك — الربط اللغوي",
    ...buildEmojiRows(guesses),
    `❌ ${mistakes} | ⏱ ${formatElapsedTime(timeMs)}`,
    siteUrl,
  ].join("\n");
}
