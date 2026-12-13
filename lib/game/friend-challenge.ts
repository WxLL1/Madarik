import { z } from "zod";

import { formatArabicCount } from "@/lib/arabic-format";
import { formatElapsedTime } from "./share";

const RLM = "\u200F";

export const FRIEND_CHALLENGE_GAMES = [
  "speed_blitz",
  "word_connections",
  "sudoku",
  "logic_grid",
] as const;

export type FriendChallengeGame = (typeof FRIEND_CHALLENGE_GAMES)[number];

export const FRIEND_CHALLENGE_CODE_REGEX = /^[a-z0-9]{6,16}$/;
export const FRIEND_CHALLENGE_TTL_DAYS = 7;
export const FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME = "منافس في مدارك";

export const friendChallengeGameSchema = z.enum(FRIEND_CHALLENGE_GAMES);
export const friendChallengeCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(FRIEND_CHALLENGE_CODE_REGEX);

export const speedBlitzDuelMetricsSchema = z.strictObject({
  score: z.number().int().min(0).max(10_000),
  maxCombo: z.number().int().min(0).max(500),
  accuracy: z.number().min(0).max(100),
  correct: z.number().int().min(0).max(500),
  wrong: z.number().int().min(0).max(500),
});
export type SpeedBlitzDuelMetrics = z.infer<typeof speedBlitzDuelMetricsSchema>;

export const wordConnectionsDuelMetricsSchema = z.strictObject({
  outcome: z.enum(["win", "loss"]),
  mistakes: z.number().int().min(0).max(4),
  timeMs: z.number().int().min(0).max(3_600_000),
});
export type WordConnectionsDuelMetrics = z.infer<
  typeof wordConnectionsDuelMetricsSchema
>;

export const sudokuDuelMetricsSchema = z.strictObject({
  size: z.union([z.literal(4), z.literal(6), z.literal(9)]),
  timeMs: z.number().int().min(0).max(7_200_000),
});
export type SudokuDuelMetrics = z.infer<typeof sudokuDuelMetricsSchema>;

export const logicGridDuelMetricsSchema = z.strictObject({
  size: z.union([z.literal(3), z.literal(4)]),
  title: z.string().trim().min(1).max(120),
  timeMs: z.number().int().min(0).max(7_200_000),
});
export type LogicGridDuelMetrics = z.infer<typeof logicGridDuelMetricsSchema>;

export type FriendChallengeMetrics =
  | SpeedBlitzDuelMetrics
  | WordConnectionsDuelMetrics
  | SudokuDuelMetrics
  | LogicGridDuelMetrics;

export const FRIEND_CHALLENGE_GAME_LABELS: Readonly<
  Record<FriendChallengeGame, string>
> = {
  speed_blitz: "التحدّي السريع",
  word_connections: "الربط اللغوي",
  sudoku: "سودوكو",
  logic_grid: "الألغاز المنطقية",
};

export interface DuelComparisonRow {
  readonly label: string;
  readonly creatorValue: string;
  readonly challengerValue: string;
}

export interface DuelComparisonResult {
  readonly winner: "challenger" | "creator" | "tie";
  readonly headline: string;
  readonly subtitle: string;
  readonly rows: readonly DuelComparisonRow[];
}

function formatAccuracyLabel(accuracy: number): string {
  const safe = Math.max(0, Math.min(100, accuracy));
  if (Number.isInteger(safe)) {
    return `${safe}%`;
  }
  return `${safe.toFixed(1).replace(/\.0$/, "")}%`;
}

export function isValidChallengeCode(code: string): boolean {
  return FRIEND_CHALLENGE_CODE_REGEX.test(code.trim().toLowerCase());
}

/**
 * Formats the creator's benchmark into a concise Arabic summary for duel
 * banners and share cards.
 */
export function formatDuelBenchmarkSummary(
  game: FriendChallengeGame,
  metrics: FriendChallengeMetrics,
): string {
  switch (game) {
    case "speed_blitz": {
      const m = metrics as SpeedBlitzDuelMetrics;
      return `${m.score} نقطة (أعلى كومبو ${m.maxCombo})`;
    }
    case "word_connections": {
      const m = metrics as WordConnectionsDuelMetrics;
      if (m.outcome === "win") {
        const mistakeText =
          m.mistakes === 0
            ? "دون أي خطأ"
            : `بـ ${formatArabicCount(m.mistakes, "mistake")}`;
        return `حلّ اللغز ${mistakeText} خلال ${formatElapsedTime(m.timeMs)}`;
      }
      return `استنفد المحاولات خلال ${formatElapsedTime(m.timeMs)}`;
    }
    case "sudoku": {
      const m = metrics as SudokuDuelMetrics;
      return `حلّ شبكة ${m.size}×${m.size} خلال ${formatElapsedTime(m.timeMs)}`;
    }
    case "logic_grid": {
      const m = metrics as LogicGridDuelMetrics;
      return `حلّ «${m.title}» (${m.size}×${m.size}) خلال ${formatElapsedTime(m.timeMs)}`;
    }
  }
}

function resolveWinnerCopy(
  winner: DuelComparisonResult["winner"],
  creatorName: string,
): Pick<DuelComparisonResult, "headline" | "subtitle"> {
  switch (winner) {
    case "challenger":
      return {
        headline: "تفوّقت في التحدّي!",
        subtitle: `حقّقت نتيجة أفضل من ${creatorName} في اللغز نفسه.`,
      };
    case "creator":
      return {
        headline: `تقدّم ${creatorName} هذه المرّة`,
        subtitle: "يمكنك إعادة المحاولة أو بدء تحدٍّ جديد بنتيجتك.",
      };
    case "tie":
      return {
        headline: "تعادل متكافئ!",
        subtitle: `تطابقت نتيجتك مع ${creatorName} تمامًا.`,
      };
  }
}

/**
 * Pure head-to-head comparison between creator and challenger metrics across
 * all 4 duel-eligible games.
 */
export function compareDuelResults(input: {
  readonly game: FriendChallengeGame;
  readonly creatorDisplayName: string;
  readonly creatorMetrics: FriendChallengeMetrics;
  readonly challengerMetrics: FriendChallengeMetrics;
}): DuelComparisonResult {
  const { game, creatorDisplayName, creatorMetrics, challengerMetrics } = input;
  const creatorName =
    creatorDisplayName.trim() || FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME;

  if (game === "speed_blitz") {
    const c = creatorMetrics as SpeedBlitzDuelMetrics;
    const p = challengerMetrics as SpeedBlitzDuelMetrics;

    let winner: DuelComparisonResult["winner"] = "tie";
    if (p.score !== c.score) {
      winner = p.score > c.score ? "challenger" : "creator";
    } else if (p.maxCombo !== c.maxCombo) {
      winner = p.maxCombo > c.maxCombo ? "challenger" : "creator";
    } else if (p.accuracy !== c.accuracy) {
      winner = p.accuracy > c.accuracy ? "challenger" : "creator";
    }

    return {
      ...resolveWinnerCopy(winner, creatorName),
      winner,
      rows: [
        {
          label: "النقاط",
          creatorValue: `${c.score}`,
          challengerValue: `${p.score}`,
        },
        {
          label: "أعلى كومبو",
          creatorValue: `${c.maxCombo}`,
          challengerValue: `${p.maxCombo}`,
        },
        {
          label: "الدقّة",
          creatorValue: formatAccuracyLabel(c.accuracy),
          challengerValue: formatAccuracyLabel(p.accuracy),
        },
      ],
    };
  }

  if (game === "word_connections") {
    const c = creatorMetrics as WordConnectionsDuelMetrics;
    const p = challengerMetrics as WordConnectionsDuelMetrics;

    let winner: DuelComparisonResult["winner"] = "tie";
    if (p.outcome !== c.outcome) {
      winner = p.outcome === "win" ? "challenger" : "creator";
    } else if (p.mistakes !== c.mistakes) {
      winner = p.mistakes < c.mistakes ? "challenger" : "creator";
    } else {
      const pSec = Math.floor(p.timeMs / 1000);
      const cSec = Math.floor(c.timeMs / 1000);
      if (pSec !== cSec) {
        winner = pSec < cSec ? "challenger" : "creator";
      }
    }

    return {
      ...resolveWinnerCopy(winner, creatorName),
      winner,
      rows: [
        {
          label: "النتيجة",
          creatorValue: c.outcome === "win" ? "تم الحل" : "انتهت المحاولات",
          challengerValue: p.outcome === "win" ? "تم الحل" : "انتهت المحاولات",
        },
        {
          label: "الأخطاء",
          creatorValue: `${c.mistakes}/4`,
          challengerValue: `${p.mistakes}/4`,
        },
        {
          label: "الوقت",
          creatorValue: formatElapsedTime(c.timeMs),
          challengerValue: formatElapsedTime(p.timeMs),
        },
      ],
    };
  }

  const cTime = (creatorMetrics as SudokuDuelMetrics | LogicGridDuelMetrics).timeMs;
  const pTime = (challengerMetrics as SudokuDuelMetrics | LogicGridDuelMetrics).timeMs;
  const cSec = Math.floor(cTime / 1000);
  const pSec = Math.floor(pTime / 1000);

  let winner: DuelComparisonResult["winner"] = "tie";
  if (pSec !== cSec) {
    winner = pSec < cSec ? "challenger" : "creator";
  }

  const descriptorRow: DuelComparisonRow =
    game === "sudoku"
      ? {
          label: "حجم الشبكة",
          creatorValue: `${(creatorMetrics as SudokuDuelMetrics).size}×${(creatorMetrics as SudokuDuelMetrics).size}`,
          challengerValue: `${(challengerMetrics as SudokuDuelMetrics).size}×${(challengerMetrics as SudokuDuelMetrics).size}`,
        }
      : {
          label: "اللغز",
          creatorValue: (creatorMetrics as LogicGridDuelMetrics).title,
          challengerValue: (challengerMetrics as LogicGridDuelMetrics).title,
        };

  return {
    ...resolveWinnerCopy(winner, creatorName),
    winner,
    rows: [
      descriptorRow,
      {
        label: "وقت الحل",
        creatorValue: formatElapsedTime(cTime),
        challengerValue: formatElapsedTime(pTime),
      },
    ],
  };
}

function joinRlmLines(lines: readonly string[]): string {
  return lines
    .map((line) => (line.startsWith(RLM) ? line : `${RLM}${line}`))
    .join("\n");
}

export function buildFriendDuelUrl(
  siteUrl: string,
  code: string,
  options?: { readonly utmSource?: string },
): string {
  const normalizedCode = code.trim().toLowerCase();
  if (!isValidChallengeCode(normalizedCode)) {
    throw new RangeError("Invalid challenge code.");
  }

  const trimmedSiteUrl = siteUrl.trim();
  if (trimmedSiteUrl.length === 0) {
    throw new RangeError("siteUrl must not be empty.");
  }

  const path = `/c/${normalizedCode}`;
  if (/^https?:\/\//i.test(trimmedSiteUrl)) {
    const url = new URL(trimmedSiteUrl);
    url.pathname = path;
    url.search = "";
    url.hash = "";
    if (options?.utmSource) {
      url.searchParams.set("utm_source", options.utmSource);
    }
    return url.toString();
  }

  const host = trimmedSiteUrl.replace(/\/+$/, "");
  return options?.utmSource
    ? `${host}${path}?utm_source=${encodeURIComponent(options.utmSource)}`
    : `${host}${path}`;
}

export function buildFriendDuelShareText(input: {
  readonly code: string;
  readonly game: FriendChallengeGame;
  readonly creatorDisplayName: string;
  readonly benchmarkSummary: string;
  readonly siteUrl: string;
}): string {
  const gameLabel = FRIEND_CHALLENGE_GAME_LABELS[input.game];
  const creatorName =
    input.creatorDisplayName.trim() || FRIEND_CHALLENGE_DEFAULT_CREATOR_NAME;
  const duelUrl = buildFriendDuelUrl(input.siteUrl, input.code, {
    utmSource: "duel",
  });

  return joinRlmLines([
    `تحدّي مدارك — ${gameLabel}`,
    `أتمّ ${creatorName} هذه الجولة: ${input.benchmarkSummary}.`,
    "العب اللغز نفسه وقارن نتيجتك مباشرة:",
    duelUrl,
  ]);
}

export function buildWhatsAppDuelUrl(shareText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
}

export function buildXDuelUrl(shareText: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
}
