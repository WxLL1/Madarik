import {
  leaderboardCategories,
  leaderboardGameSchema,
  type LeaderboardGame,
} from "@/lib/api/leaderboards";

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

interface ArabicCountForms {
  readonly zeroUnit: string;
  readonly one: string;
  readonly two: string;
  readonly few: string;
  readonly many: string;
  readonly hundred: string;
}

const SOLVE_COUNT_FORMS: ArabicCountForms = {
  zeroUnit: "حلول",
  one: "حل واحد",
  two: "حلّان",
  few: "حلول",
  many: "حلًا",
  hundred: "حل",
};

const DIGIT_COUNT_FORMS: ArabicCountForms = {
  zeroUnit: "أرقام",
  one: "رقم واحد",
  two: "رقمان",
  few: "أرقام",
  many: "رقمًا",
  hundred: "رقم",
};

/**
 * Pure per-game metadata for all DB-backed leaderboards (PRD §5.11).
 * Daily Word Connections intentionally has no leaderboard.
 */
export const GAME_LEADERBOARD_CONFIGS: Readonly<
  Record<LeaderboardGame, GameLeaderboardConfig>
> = {
  matrix: {
    game: "matrix",
    route: "/matrix",
    title: "لوحة صدارة ذاكرة المصفوفة",
    subtitle: "الترتيب حسب أعلى مستوى مسجّل.",
    badgeLabel: null,
    emptyMessage: "لا توجد نتائج مسجّلة في ذاكرة المصفوفة بعد.",
    defaultCategory: null,
    categories: null,
  },
  sudoku: {
    game: "sudoku",
    route: "/sudoku",
    title: "لوحة صدارة سودوكو الصغير",
    subtitle: "الترتيب حسب عدد الألغاز المحلولة في كل مقاس.",
    badgeLabel: null,
    emptyMessage: "لا توجد حلول مسجّلة في هذا المقاس بعد.",
    defaultCategory: "4",
    categories: [
      { value: "4", label: "4×4", isBidi: true },
      { value: "6", label: "6×6", isBidi: true },
      { value: "9", label: "9×9", isBidi: true },
    ],
  },
  logic_grid: {
    game: "logic_grid",
    route: "/logic-grid",
    title: "لوحة صدارة الألغاز المنطقية",
    subtitle: "الترتيب حسب عدد الألغاز المحلولة في كل حجم.",
    badgeLabel: null,
    emptyMessage: "لا توجد حلول مسجّلة في هذا الحجم بعد.",
    defaultCategory: "3",
    categories: [
      { value: "3", label: "3×3", isBidi: true },
      { value: "4", label: "4×4", isBidi: true },
    ],
  },
  n_back: {
    game: "n_back",
    route: "/n-back",
    title: "لوحة صدارة N-Back",
    subtitle: "الترتيب حسب أعلى دقّة في جلسة تشمل 10 قرارات على الأقل.",
    badgeLabel: null,
    emptyMessage: "لا توجد جلسات مؤهّلة في هذا المستوى بعد.",
    defaultCategory: "2",
    categories: [
      { value: "2", label: "2-Back", isBidi: true },
      { value: "3", label: "3-Back", isBidi: true },
    ],
  },
  reverse_recall: {
    game: "reverse_recall",
    route: "/reverse-recall",
    title: "لوحة صدارة الاستدعاء العكسي",
    subtitle: "الترتيب حسب أطول تسلسل أرقام صحيح.",
    badgeLabel: null,
    emptyMessage: "لا توجد نتائج مسجّلة في الاستدعاء العكسي بعد.",
    defaultCategory: null,
    categories: null,
  },
  speed_blitz: {
    game: "speed_blitz",
    route: "/speed-blitz",
    title: "لوحة صدارة الأسبوع",
    subtitle: "الأسبوع من الأحد 00:00 إلى السبت 24:00 بتوقيت الرياض.",
    badgeLabel: "أسبوعيًا",
    emptyMessage: "لا توجد نتائج مسجّلة هذا الأسبوع بعد. كن أول المتصدرين!",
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

/**
 * Ordered game tabs for the home Brain Challenge leaderboard section
 * (PRD §5.11, §5.17): Weekend Speed Blitz weekly board leads, followed by the
 * remaining fixed-condition leaderboard games in platform order.
 */
export const HOME_LEADERBOARD_TABS: readonly HomeLeaderboardTab[] = [
  { game: "speed_blitz", label: "التحدّي السريع" },
  { game: "matrix", label: "ذاكرة المصفوفة" },
  { game: "sudoku", label: "سودوكو الصغير" },
  { game: "logic_grid", label: "الألغاز المنطقية" },
  { game: "n_back", label: "N-Back", labelBidi: true },
  { game: "reverse_recall", label: "الاستدعاء العكسي" },
];

/**
 * Resolves a home leaderboard tab value to a canonical LeaderboardGame, falling
 * back to the default Speed Blitz weekly board for unknown values.
 */
export function resolveHomeLeaderboardGame(game?: string | null): LeaderboardGame {
  const parsed = leaderboardGameSchema.safeParse(game);
  return parsed.success ? parsed.data : DEFAULT_HOME_LEADERBOARD_GAME;
}

/**
 * Resolves the initial category tab for a game leaderboard, falling back to
 * the game's default category whenever preferredCategory is missing or invalid.
 */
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

function formatArabicCountMetric(
  value: number,
  forms: ArabicCountForms,
): FormattedLeaderboardMetric {
  const count = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;

  if (count === 0) {
    return {
      prefix: null,
      numberText: "0",
      suffix: forms.zeroUnit,
      standaloneText: null,
      plainText: `0 ${forms.zeroUnit}`,
    };
  }

  if (count === 1) {
    return {
      prefix: null,
      numberText: null,
      suffix: null,
      standaloneText: forms.one,
      plainText: forms.one,
    };
  }

  if (count === 2) {
    return {
      prefix: null,
      numberText: null,
      suffix: null,
      standaloneText: forms.two,
      plainText: forms.two,
    };
  }

  const mod100 = count % 100;
  let suffix = forms.hundred;
  if (mod100 >= 3 && mod100 <= 10) {
    suffix = forms.few;
  } else if (mod100 >= 11 && mod100 <= 99) {
    suffix = forms.many;
  }

  const numberText = String(count);
  return {
    prefix: null,
    numberText,
    suffix,
    standaloneText: null,
    plainText: `${numberText} ${suffix}`,
  };
}

/**
 * Formats a leaderboard metric value into Arabic parts so UI components can
 * isolate Western numerals inside <bdi className="tabular-nums">.
 */
export function formatLeaderboardMetric(
  game: LeaderboardGame,
  value: number,
): FormattedLeaderboardMetric {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;

  switch (game) {
    case "matrix": {
      const level = String(Math.round(safeValue));
      return {
        prefix: "المستوى",
        numberText: level,
        suffix: null,
        standaloneText: null,
        plainText: `المستوى ${level}`,
      };
    }
    case "n_back": {
      const clamped = Math.min(100, safeValue);
      const rounded = Math.round(clamped * 100) / 100;
      const numberText = `${rounded}%`;
      return {
        prefix: null,
        numberText,
        suffix: null,
        standaloneText: null,
        plainText: numberText,
      };
    }
    case "sudoku":
    case "logic_grid":
      return formatArabicCountMetric(safeValue, SOLVE_COUNT_FORMS);
    case "reverse_recall":
      return formatArabicCountMetric(safeValue, DIGIT_COUNT_FORMS);
    case "speed_blitz": {
      const score = String(Math.round(safeValue));
      return {
        prefix: null,
        numberText: score,
        suffix: "نقطة",
        standaloneText: null,
        plainText: `${score} نقطة`,
      };
    }
  }
}
