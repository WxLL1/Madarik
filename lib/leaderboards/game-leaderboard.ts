import {
  leaderboardCategories,
  type LeaderboardGame,
} from "@/lib/api/leaderboard-constants";
import { splitArabicBidiTokens, type ArabicBidiSegment } from "@/lib/arabic-format";

export interface LeaderboardCategoryOption {
  readonly value: string;
  readonly label: string;
  readonly isBidi?: boolean;
}

export interface GameLeaderboardConfig {
  readonly game: LeaderboardGame;
  readonly route: string;
  readonly title: string;
  readonly subtitle: string;
  readonly subtitleParts: readonly ArabicBidiSegment[];
  readonly badgeLabel: string | null;
  readonly emptyMessage: string;
  readonly defaultCategory: string | null;
  readonly categories: readonly LeaderboardCategoryOption[] | null;
}

export interface FormattedLeaderboardMetric {
  readonly prefix: string | null;
  readonly numberText: string | null;
  readonly suffix: string | null;
  readonly standaloneText: string | null;
  readonly plainText: string;
}

/**
 * Pure per-board metadata for DB-backed leaderboards: limited to
 * Weekend Speed Blitz (weekly), Weekly XP (weekly), and cumulative total XP.
 */
export const GAME_LEADERBOARD_CONFIGS: Readonly<
  Record<LeaderboardGame, GameLeaderboardConfig>
> = {
  speed_blitz: {
    game: "speed_blitz",
    route: "/speed-blitz",
    title: "لوحة صدارة الأسبوع",
    subtitle: "الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض.",
    subtitleParts: splitArabicBidiTokens(
      "الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض.",
    ),
    badgeLabel: "أسبوعيًا",
    emptyMessage: "لا توجد نتائج مسجّلة هذا الأسبوع بعد. كن أول المتصدرين!",
    defaultCategory: null,
    categories: null,
  },
  weekly_xp: {
    game: "weekly_xp",
    route: "/profile",
    title: "لوحة صدارة الأسبوع — نقاط الخبرة",
    subtitle: "الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض.",
    subtitleParts: splitArabicBidiTokens(
      "الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض.",
    ),
    badgeLabel: "أسبوعيًا",
    emptyMessage: "لا توجد نقاط خبرة مسجّلة هذا الأسبوع بعد.",
    defaultCategory: null,
    categories: null,
  },
  xp: {
    game: "xp",
    route: "/profile",
    title: "لوحة صدارة نقاط الخبرة",
    subtitle: "الترتيب التراكمي لأعلى 20 لاعبًا في مجموع نقاط الخبرة.",
    subtitleParts: splitArabicBidiTokens(
      "الترتيب التراكمي لأعلى 20 لاعبًا في مجموع نقاط الخبرة.",
    ),
    badgeLabel: "تراكميًا",
    emptyMessage: "لا توجد نقاط خبرة مسجّلة بعد.",
    defaultCategory: null,
    categories: null,
  },
};

export interface HomeLeaderboardTab {
  readonly game: LeaderboardGame;
  readonly label: string;
  readonly labelBidi?: boolean;
}

export const DEFAULT_HOME_LEADERBOARD_GAME: LeaderboardGame = "speed_blitz";

export const HOME_LEADERBOARD_TABS: readonly HomeLeaderboardTab[] = [
  { game: "speed_blitz", label: "التحدّي السريع" },
  { game: "weekly_xp", label: "نقاط الأسبوع" },
  { game: "xp", label: "نقاط الخبرة" },
];

export function resolveHomeLeaderboardGame(game?: string | null): LeaderboardGame {
  return game === "speed_blitz" || game === "weekly_xp" || game === "xp"
    ? game
    : DEFAULT_HOME_LEADERBOARD_GAME;
}

export function resolveInitialLeaderboardCategory(
  game: LeaderboardGame,
  preferredCategory?: string | null,
): string | null {
  const allowed = leaderboardCategories[game];
  if (allowed === null) {
    return null;
  }

  if (preferredCategory && allowed.includes(preferredCategory)) {
    return preferredCategory;
  }

  return GAME_LEADERBOARD_CONFIGS[game].defaultCategory;
}

/**
 * Formats a leaderboard metric value into Arabic parts so UI components can
 * isolate Western numerals inside <bdi className="tabular-nums">.
 */
export function formatLeaderboardMetric(
  game: LeaderboardGame,
  value: number,
): FormattedLeaderboardMetric {
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const numberText = String(safeValue);

  switch (game) {
    case "speed_blitz":
    case "weekly_xp":
    case "xp":
      return {
        prefix: null,
        numberText,
        suffix: "نقطة",
        standaloneText: null,
        plainText: `${numberText} نقطة`,
      };
  }
}
