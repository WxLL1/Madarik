import { z } from "zod";

import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import {
  buildDailyStagePlan,
  DAILY_STAGE_DIFFICULTY_LABELS,
  DAILY_STAGE_GAME_LABELS,
  type DailyStageDifficulty,
  type DailyStageGame,
} from "@/lib/game/daily-bundle";
import { LOGIC_XP_REWARD, type LogicGridSize } from "@/lib/game/logic-grid";
import { getPuzzleNumber, type CivilDate } from "@/lib/game/riyadh-date";
import { GAME_GUIDES, HOME_SEO_DESCRIPTION } from "@/lib/seo/game-guides";

export const OG_CARD_KINDS = [
  "brand",
  "daily",
  "speed_blitz",
  "word_connections",
  "matrix",
  "sudoku",
  "logic_grid",
  "n_back",
  "reverse_recall",
  "roots",
] as const;

export type OgCardKind = (typeof OG_CARD_KINDS)[number];

const GAME_PARAM_ALIASES: Readonly<Record<string, OgCardKind>> = {
  brand: "brand",
  daily: "daily",
  daily_puzzle: "daily",
  "daily-puzzle": "daily",
  speed_blitz: "speed_blitz",
  "speed-blitz": "speed_blitz",
  word_connections: "word_connections",
  "word-connections": "word_connections",
  matrix: "matrix",
  sudoku: "sudoku",
  logic_grid: "logic_grid",
  "logic-grid": "logic_grid",
  n_back: "n_back",
  "n-back": "n_back",
  reverse_recall: "reverse_recall",
  "reverse-recall": "reverse_recall",
  roots: "roots",
};

const rawIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0);

export interface ParsedOgQuery {
  readonly kind: OgCardKind;
  readonly logicPuzzleId: number | null;
}

/** Parses and validates `/api/og` query params strictly. */
export function parseOgQuery(searchParams: URLSearchParams): ParsedOgQuery | null {
  const rawGame = searchParams.get("game");
  let kind: OgCardKind = "brand";

  if (rawGame !== null) {
    const normalized = GAME_PARAM_ALIASES[rawGame.trim()];
    if (normalized === undefined) {
      return null;
    }
    kind = normalized;
  }

  const rawId = searchParams.get("id");
  let logicPuzzleId: number | null = null;
  if (rawId !== null) {
    const parsedId = rawIdSchema.safeParse(rawId.trim());
    if (!parsedId.success || kind !== "logic_grid") {
      return null;
    }
    logicPuzzleId = parsedId.data;
  }

  return { kind, logicPuzzleId };
}

export interface RtlVisualWord {
  readonly leading: readonly string[];
  readonly core: string;
  readonly trailing: readonly string[];
}

const MIRRORED_RTL_PUNCT: Readonly<Record<string, string>> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
  "«": "»",
  "»": "«",
};

const PUNCT_CHAR_RE = /[()[\]{}«»"'،؛:؟!.,—–·]/;
const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;

function mirrorRtlPunct(ch: string): string {
  return MIRRORED_RTL_PUNCT[ch] ?? ch;
}

/**
 * Breaks an Arabic or mixed RTL sentence into atomic visual clusters for
 * Satori (`next/og`), whose built-in Yoga+OpenType engine shapes single words
 * RTL internally but lays out multi-word strings strictly left-to-right and
 * isolates adjacent neutral punctuation outside Arabic runs.
 */
export function tokenizeRtlForSatori(text: string): readonly RtlVisualWord[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }

  return trimmed.split(/\s+/).map((rawWord) => {
    const chars = Array.from(rawWord);

    // Keep balanced pure-LTR parenthesized tokens (if any) intact except outer sentence punct.
    const hasArabic = ARABIC_CHAR_RE.test(rawWord);
    let start = 0;
    while (start < chars.length && PUNCT_CHAR_RE.test(chars[start]!)) {
      if (!hasArabic && chars[start] === "(" && chars.includes(")")) {
        break;
      }
      start++;
    }

    let end = chars.length;
    while (end > start && PUNCT_CHAR_RE.test(chars[end - 1]!)) {
      if (!hasArabic && chars[end - 1] === ")" && chars.slice(0, end).includes("(")) {
        break;
      }
      end--;
    }

    // Pure punctuation token (e.g. "·", "—") stays a single standalone core.
    if (start >= end) {
      return {
        leading: [],
        core: rawWord,
        trailing: [],
      };
    }

    return {
      leading: chars.slice(0, start).map(mirrorRtlPunct),
      core: chars.slice(start, end).join(""),
      trailing: chars.slice(end).map(mirrorRtlPunct),
    };
  });
}

export interface OgDailyStageBadge {
  readonly stageIndex: number;
  readonly stageNumber: string;
  readonly game: DailyStageGame;
  readonly gameLabel: string;
  readonly difficulty: DailyStageDifficulty;
  readonly difficultyLabel: string;
}

export type OgCardModel =
  | {
      readonly kind: "brand";
      readonly title: string;
      readonly subtitle: string;
      readonly description: string;
      readonly pills: readonly string[];
    }
  | {
      readonly kind: "daily";
      readonly puzzleNumber: number | null;
      readonly puzzleDate: CivilDate;
      readonly stages: readonly OgDailyStageBadge[];
    }
  | {
      readonly kind: Exclude<OgCardKind, "brand" | "daily">;
      readonly title: string;
      readonly badge: string;
      readonly subtitle: string;
      readonly pills: readonly string[];
    };

export interface OgLogicPuzzleMeta {
  readonly id: number;
  readonly size: LogicGridSize;
  readonly title: string;
}

function tryPuzzleNumber(
  launchDate: CivilDate | undefined,
  puzzleDate: CivilDate,
): number | null {
  if (!launchDate) {
    return null;
  }
  try {
    return getPuzzleNumber(launchDate, puzzleDate);
  } catch {
    return null;
  }
}

const GAME_OG_PILLS: Readonly<
  Record<Exclude<OgCardKind, "brand" | "daily">, readonly string[]>
> = {
  speed_blitz: ["90 ثانية متواصلة", "نظام الكومبو", "لوحة صدارة أسبوعية"],
  word_connections: ["16 كلمة", "4 مجموعات", "4 مستويات صعوبة"],
  matrix: ["من 3×3 إلى 6×6", "3 أرواح", "ذاكرة بصرية"],
  sudoku: ["4×4 · 6×6 · 9×9", "تحقّق فوري", "حلّ وحيد"],
  logic_grid: ["3×3 · 4×4", "معطيات بالعربية الفصحى", "تلميحات فورية"],
  n_back: ["2-Back · 3-Back", "24 خطوة", "حروف عربية"],
  reverse_recall: ["من 3 إلى 9 أرقام", "3 أرواح", "إدخال معكوس"],
  roots: ["3 جذور ثلاثية", "شبكة 3×3", "اشتقاق وموازين صرفية"],
};

const GAME_OG_BADGE: Readonly<Record<Exclude<OgCardKind, "brand" | "daily">, string>> =
  {
    speed_blitz: "90 ثانية",
    word_connections: "الربط اللغوي",
    matrix: "تحدّي بصري",
    sudoku: "ألغاز الأرقام",
    logic_grid: "الألغاز المنطقية",
    n_back: "تتبّع التسلسل",
    reverse_recall: "الأرقام المعكوسة",
    roots: "الجذور والمشتقّات",
  };

/**
 * Pure view-model builder for `/api/og` cards across brand, `/daily`, all
 * 7 standalone games, and specific `/logic-grid/[id]` pages.
 */
export function buildOgCardModel(input: {
  readonly query: ParsedOgQuery;
  readonly riyadhToday: CivilDate;
  readonly launchDate?: CivilDate;
  readonly logicPuzzle?: OgLogicPuzzleMeta | null;
}): OgCardModel {
  const { query, riyadhToday, launchDate, logicPuzzle } = input;

  if (query.kind === "brand") {
    return {
      kind: "brand",
      title: "مدارك",
      subtitle: MADARIK_DISCLAIMER,
      description: HOME_SEO_DESCRIPTION,
      pills: [
        "لغز اليوم · 6 مراحل",
        "التحدّي السريع · 90 ثانية",
        "6 ألعاب ذهنية متاحة دائمًا",
      ],
    };
  }

  if (query.kind === "daily") {
    const plan = buildDailyStagePlan(riyadhToday);
    return {
      kind: "daily",
      puzzleNumber: tryPuzzleNumber(launchDate, riyadhToday),
      puzzleDate: riyadhToday,
      stages: plan.map((slot) => ({
        stageIndex: slot.stageIndex,
        stageNumber: String(slot.stageIndex + 1),
        game: slot.game,
        gameLabel: DAILY_STAGE_GAME_LABELS[slot.game],
        difficulty: slot.difficulty,
        difficultyLabel: DAILY_STAGE_DIFFICULTY_LABELS[slot.difficulty],
      })),
    };
  }

  if (query.kind === "logic_grid" && logicPuzzle) {
    const xp = LOGIC_XP_REWARD[logicPuzzle.size];
    return {
      kind: "logic_grid",
      title: logicPuzzle.title,
      badge: `الألغاز المنطقية · ${logicPuzzle.size}×${logicPuzzle.size}`,
      subtitle: `استنتج الارتباط الصحيح بين الفئات من المعطيات دون تعارض (${xp} نقطة خبرة).`,
      pills: [
        `شبكة ${logicPuzzle.size}×${logicPuzzle.size}`,
        `${xp} نقطة خبرة`,
        "حلّ وحيد معتمد",
      ],
    };
  }

  const guide = GAME_GUIDES[query.kind];
  return {
    kind: query.kind,
    title: guide.title,
    badge: GAME_OG_BADGE[query.kind],
    subtitle: guide.summary,
    pills: GAME_OG_PILLS[query.kind],
  };
}
