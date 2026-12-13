import { formatArabicCount } from "@/lib/arabic-format";
import type { GameKey } from "@/lib/progression/daily-challenges";
import {
  DAILY_STAGE_COUNT,
  DAILY_STAGE_GAME_LABELS,
  type DailyStageDifficulty,
  type DailyStageSummary,
} from "./daily-bundle";
import type { LogicGridSize } from "./logic-grid";
import type { NBackLevel } from "./n-back";
import type { Difficulty } from "./schemas";
import type { SudokuSize } from "./sudoku";

const RLM = "\u200F";
const SHARE_UTM_SOURCE = "share";

export const GAME_SHARE_PATHS = {
  daily_puzzle: "/daily",
  word_connections: "/word-connections",
  matrix: "/matrix",
  sudoku: "/sudoku",
  logic_grid: "/logic-grid",
  n_back: "/n-back",
  reverse_recall: "/reverse-recall",
  speed_blitz: "/speed-blitz",
  roots: "/roots",
} as const satisfies Record<GameKey, string>;

export type ShareDifficulty = Difficulty;

export interface WordConnectionsShareInput {
  guesses: readonly (readonly ShareDifficulty[])[];
  mistakes: number;
  timeMs: number;
  /** Origin or site URL, for example "https://madarik.app". */
  siteUrl: string;
}

export interface DailyBundleShareInput {
  puzzleNumber: number;
  stages: readonly Pick<DailyStageSummary, "game" | "difficulty" | "passed">[];
  timeMs: number;
  /** Origin or site URL, for example "https://madarik.app". */
  siteUrl: string;
}

export interface SpeedBlitzShareInput {
  score: number;
  maxCombo: number;
  accuracy: number;
  siteUrl: string;
}

export interface SudokuShareInput {
  size: SudokuSize;
  timeMs: number;
  siteUrl: string;
}

export interface LogicGridShareInput {
  title: string;
  size: LogicGridSize;
  timeMs: number;
  siteUrl: string;
}

export interface MatrixShareInput {
  bestLevel: number;
  siteUrl: string;
}

export interface NBackShareInput {
  level: NBackLevel;
  accuracy: number;
  siteUrl: string;
}

export interface ReverseRecallShareInput {
  bestLength: number;
  siteUrl: string;
}

export interface RootsShareInput {
  stagesPassed: number;
  correctDerivations: number;
  mistakes: number;
  siteUrl: string;
}

export interface RankMilestoneShareInput {
  rankName: string;
  totalXp: number;
  siteUrl: string;
}

export const DIFFICULTY_EMOJI = {
  1: "🟨",
  2: "🟩",
  3: "🟦",
  4: "🟪",
} as const satisfies Record<ShareDifficulty, string>;

export const DAILY_STAGE_DIFFICULTY_EMOJI: Readonly<
  Record<DailyStageDifficulty, string>
> = {
  easy: "🟩",
  medium: "🟨",
  hard: "🟥",
};

function assertNonNegativeInteger(value: number, fieldName: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative integer.`);
  }
  return value;
}

function assertPositiveInteger(value: number, fieldName: string): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(`${fieldName} must be a positive integer.`);
  }
  return value;
}

function formatAccuracyPercent(accuracy: number): string {
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) {
    throw new RangeError("accuracy must be a finite percentage between 0 and 100.");
  }

  if (Number.isInteger(accuracy)) {
    return `${accuracy}%`;
  }

  return `${accuracy.toFixed(2).replace(/\.?0+$/, "")}%`;
}

function joinRlmLines(lines: readonly string[]): string {
  return lines
    .map((line) => (line.startsWith(RLM) ? line : `${RLM}${line}`))
    .join("\n");
}

/**
 * Builds a clean share link for a game route or the home page with
 * `utm_source=share` attribution for KPI tracking (E3.3 / E3.4).
 */
export function buildGameShareUrl(siteUrl: string, path: string): string {
  const trimmedSiteUrl = siteUrl.trim();
  if (trimmedSiteUrl.length === 0) {
    throw new RangeError("siteUrl must not be empty.");
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (/^https?:\/\//i.test(trimmedSiteUrl)) {
    const url = new URL(trimmedSiteUrl);
    url.pathname = normalizedPath === "/" ? "/" : normalizedPath.replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    url.searchParams.set("utm_source", SHARE_UTM_SOURCE);
    return url.toString();
  }

  const normalizedHost = trimmedSiteUrl.replace(/\/+$/, "");
  const suffix = normalizedPath === "/" ? "" : normalizedPath.replace(/\/+$/, "");
  return `${normalizedHost}${suffix}?utm_source=${SHARE_UTM_SOURCE}`;
}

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

  return joinRlmLines([
    `مدارك #${puzzleNumber} — ${passedCount}/${DAILY_STAGE_COUNT}`,
    ...stageLines,
    `⏱ ${formatElapsedTime(timeMs)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.daily_puzzle),
  ]);
}

/** Builds the spoiler-free share grid for standalone Word Connections runs. */
export function buildWordConnectionsShareText({
  guesses,
  mistakes,
  timeMs,
  siteUrl,
}: WordConnectionsShareInput): string {
  assertNonNegativeInteger(mistakes, "mistakes");

  return joinRlmLines([
    "مدارك — الربط اللغوي",
    ...buildEmojiRows(guesses),
    `❌ ${mistakes} | ⏱ ${formatElapsedTime(timeMs)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.word_connections),
  ]);
}

/** Builds a spoiler-free share summary for Weekend Speed Blitz. */
export function buildSpeedBlitzShareText({
  score,
  maxCombo,
  accuracy,
  siteUrl,
}: SpeedBlitzShareInput): string {
  const safeScore = assertNonNegativeInteger(score, "score");
  const safeMaxCombo = assertNonNegativeInteger(maxCombo, "maxCombo");

  return joinRlmLines([
    "مدارك — التحدّي السريع ⚡",
    `النقاط: ${safeScore} | أعلى كومبو: ${safeMaxCombo} | الدقّة: ${formatAccuracyPercent(accuracy)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.speed_blitz),
  ]);
}

/** Builds a spoiler-free share summary for Mini Sudoku. */
export function buildSudokuShareText({
  size,
  timeMs,
  siteUrl,
}: SudokuShareInput): string {
  return joinRlmLines([
    "مدارك — سودوكو",
    `الشبكة: ${size}×${size} | ⏱ ${formatElapsedTime(timeMs)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.sudoku),
  ]);
}

/** Builds a spoiler-free share summary for Logic Grid Puzzles. */
export function buildLogicGridShareText({
  title,
  size,
  timeMs,
  siteUrl,
}: LogicGridShareInput): string {
  const trimmedTitle = title.trim();
  if (trimmedTitle.length === 0) {
    throw new RangeError("title must not be empty.");
  }

  return joinRlmLines([
    "مدارك — الألغاز المنطقية",
    `«${trimmedTitle}» (${size}×${size}) | ⏱ ${formatElapsedTime(timeMs)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.logic_grid),
  ]);
}

/** Builds a spoiler-free share summary for Visual Matrix Memory. */
export function buildMatrixShareText({ bestLevel, siteUrl }: MatrixShareInput): string {
  const safeLevel = assertPositiveInteger(bestLevel, "bestLevel");

  return joinRlmLines([
    "مدارك — ذاكرة المصفوفة",
    `أفضل مستوى: ${safeLevel}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.matrix),
  ]);
}

/** Builds a spoiler-free share summary for N-Back. */
export function buildNBackShareText({
  level,
  accuracy,
  siteUrl,
}: NBackShareInput): string {
  return joinRlmLines([
    "مدارك — N-Back",
    `المستوى: ${level}-Back | الدقّة: ${formatAccuracyPercent(accuracy)}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.n_back),
  ]);
}

/** Builds a spoiler-free share summary for Reverse Sequence Recall. */
export function buildReverseRecallShareText({
  bestLength,
  siteUrl,
}: ReverseRecallShareInput): string {
  const safeBestLength = assertPositiveInteger(bestLength, "bestLength");

  return joinRlmLines([
    "مدارك — الاستدعاء العكسي",
    `أطول تسلسل: ${formatArabicCount(safeBestLength, "digit")}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.reverse_recall),
  ]);
}

/** Builds a spoiler-free share summary for Roots & Derivation (شبكة الجذور). */
export function buildRootsShareText({
  stagesPassed,
  correctDerivations,
  mistakes,
  siteUrl,
}: RootsShareInput): string {
  const safeStages = assertNonNegativeInteger(stagesPassed, "stagesPassed");
  if (safeStages > 3) {
    throw new RangeError("stagesPassed must be between 0 and 3.");
  }
  const safeCorrect = assertNonNegativeInteger(
    correctDerivations,
    "correctDerivations",
  );
  const safeMistakes = assertNonNegativeInteger(mistakes, "mistakes");
  const bars = [0, 1, 2].map((index) => (index < safeStages ? "🟩" : "🟥")).join("");

  return joinRlmLines([
    `مدارك — شبكة الجذور ${safeStages}/3`,
    `${bars} | ${safeCorrect}/15 مشتقًا · أخطاء: ${safeMistakes}`,
    buildGameShareUrl(siteUrl, GAME_SHARE_PATHS.roots),
  ]);
}

/** Builds a spoiler-free rank milestone card from /profile. */
export function buildRankMilestoneShareText({
  rankName,
  totalXp,
  siteUrl,
}: RankMilestoneShareInput): string {
  const trimmedRankName = rankName.trim();
  if (trimmedRankName.length === 0) {
    throw new RangeError("rankName must not be empty.");
  }

  const safeXp = assertNonNegativeInteger(totalXp, "totalXp");

  return joinRlmLines([
    "مدارك — رتبة جديدة",
    `الرتبة: ${trimmedRankName} | نقاط الخبرة: ${safeXp}`,
    buildGameShareUrl(siteUrl, "/"),
  ]);
}
