import type { MeResponse } from "@/lib/api/me";
import { getGameProgress } from "@/lib/api/me-progress";
import {
  formatArabicCountParts,
  splitArabicBidiTokens,
  type ArabicBidiToken,
} from "@/lib/arabic-format";
import type { GameKey } from "@/lib/progression/daily-challenges";

export type HomeGameCardTagPart = ArabicBidiToken;

export interface HomeGameCardDefinition {
  readonly key: GameKey;
  readonly href: string;
  readonly title: string;
  readonly titleBidi?: boolean;
  readonly description: string;
  readonly descriptionParts: readonly HomeGameCardTagPart[];
  readonly formatTag: readonly HomeGameCardTagPart[];
  readonly featured: boolean;
  readonly badgeNumber: string | null;
  readonly badgeUnit: string | null;
}

export interface HomeGameCardProgress {
  readonly prefix: string;
  readonly numberText: string;
  readonly suffix: string | null;
}

/** Standalone metadata for the 6-stage Daily Puzzle (used in Profile & challenges). */
export const DAILY_PUZZLE_HOME_CARD: HomeGameCardDefinition = {
  key: "daily_puzzle",
  href: "/daily",
  title: "لغز اليوم",
  description: "جولة يومية واحدة من 6 مراحل تجمع ألعاب المنصّة الست بصعوبة موزونة.",
  descriptionParts: splitArabicBidiTokens(
    "جولة يومية واحدة من 6 مراحل تجمع ألعاب المنصّة الست بصعوبة موزونة.",
  ),
  formatTag: [{ text: "6", bidi: true }, { text: "مراحل متوازنة يوميًا" }],
  featured: false,
  badgeNumber: null,
  badgeUnit: null,
};

/** Featured Speed Blitz spotlight card displayed above Brain Challenges. */
export const SPEED_BLITZ_HOME_CARD: HomeGameCardDefinition = {
  key: "speed_blitz",
  href: "/speed-blitz",
  title: "التحدّي السريع",
  description:
    "جولة متواصلة من الأسئلة الذهنية مع نظام الكومبو ولوحة الصدارة الأسبوعية.",
  descriptionParts: splitArabicBidiTokens(
    "جولة متواصلة من الأسئلة الذهنية مع نظام الكومبو ولوحة الصدارة الأسبوعية.",
  ),
  formatTag: [{ text: "جولة" }, { text: "90", bidi: true }, { text: "ثانية · كومبو" }],
  featured: true,
  badgeNumber: "90",
  badgeUnit: "ثانية",
};

/**
 * The six always-available Brain Challenge games shown in the directory grid,
 * starting with standalone "الربط اللغوي" at /word-connections.
 */
export const BRAIN_CHALLENGE_CARDS: readonly HomeGameCardDefinition[] = [
  {
    key: "word_connections",
    href: "/word-connections",
    title: "الربط اللغوي",
    description: "صل 16 كلمة في أربع مجموعات مترابطة دلاليًا من بنك الألغاز المتجدد.",
    descriptionParts: splitArabicBidiTokens(
      "صل 16 كلمة في أربع مجموعات مترابطة دلاليًا من بنك الألغاز المتجدد.",
    ),
    formatTag: [
      { text: "16", bidi: true },
      { text: "كلمة ·" },
      { text: "4", bidi: true },
      { text: "مجموعات" },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "matrix",
    href: "/matrix",
    title: "ذاكرة المصفوفة",
    description: "راقب البلاطات المضيئة لثانيتين، ثم أعد إنتاجها من ذاكرتك.",
    descriptionParts: splitArabicBidiTokens(
      "راقب البلاطات المضيئة لثانيتين، ثم أعد إنتاجها من ذاكرتك.",
    ),
    formatTag: [
      { text: "شبكات" },
      { text: "3×3", bidi: true },
      { text: "إلى" },
      { text: "6×6", bidi: true },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "sudoku",
    href: "/sudoku",
    title: "سودوكو",
    description: "املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.",
    descriptionParts: splitArabicBidiTokens(
      "املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.",
    ),
    formatTag: [
      { text: "4×4", bidi: true },
      { text: "·" },
      { text: "6×6", bidi: true },
      { text: "·" },
      { text: "9×9", bidi: true },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "logic_grid",
    href: "/logic-grid",
    title: "الألغاز المنطقية",
    description: "اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.",
    descriptionParts: splitArabicBidiTokens(
      "اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.",
    ),
    formatTag: [
      { text: "3×3", bidi: true },
      { text: "·" },
      { text: "4×4", bidi: true },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "n_back",
    href: "/n-back",
    title: "N-Back",
    titleBidi: true,
    description: "راقب تسلسل الحروف العربية، وحدّد التطابق قبل خطوتين أو ثلاث.",
    descriptionParts: splitArabicBidiTokens(
      "راقب تسلسل الحروف العربية، وحدّد التطابق قبل خطوتين أو ثلاث.",
    ),
    formatTag: [
      { text: "2-Back", bidi: true },
      { text: "·" },
      { text: "3-Back", bidi: true },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "reverse_recall",
    href: "/reverse-recall",
    title: "الاستدعاء العكسي",
    description: "احفظ تسلسل الأرقام المعروض، ثم أعد إدخاله بالترتيب المعكوس.",
    descriptionParts: splitArabicBidiTokens(
      "احفظ تسلسل الأرقام المعروض، ثم أعد إدخاله بالترتيب المعكوس.",
    ),
    formatTag: [
      { text: "من" },
      { text: "3", bidi: true },
      { text: "إلى" },
      { text: "9", bidi: true },
      { text: "أرقام" },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "roots",
    href: "/roots",
    title: "شبكة الجذور",
    description: "استخرج المشتقّات الأصيلة للجذر الثلاثي وتجنّب الكلمات الدخيلة.",
    descriptionParts: splitArabicBidiTokens(
      "استخرج المشتقّات الأصيلة للجذر الثلاثي وتجنّب الكلمات الدخيلة.",
    ),
    formatTag: [
      { text: "3", bidi: true },
      { text: "جذور ثلاثية" },
    ],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
];

/** Canonical ordered catalog covering all 7 featured/brain-challenge cards. */
export const HOME_GAME_CARDS: readonly HomeGameCardDefinition[] = [
  ...BRAIN_CHALLENGE_CARDS,
  SPEED_BLITZ_HOME_CARD,
];

/**
 * Formats a signed-in user's server progress line for a home game card, or
 * returns null for guests, unloaded data, or games with zero recorded runs.
 */
export function formatHomeGameCardProgress(
  game: GameKey,
  me: MeResponse | undefined,
): HomeGameCardProgress | null {
  const row = getGameProgress(me, game);
  if (row === undefined) {
    return null;
  }

  switch (game) {
    case "daily_puzzle":
      if (row.plays <= 0) {
        return null;
      }
      return {
        prefix: "أفضل نتيجة يومية:",
        numberText: `${Math.min(6, row.bestScore)}/6`,
        suffix: "مراحل",
      };
    case "word_connections":
      if (row.solves <= 0) {
        return null;
      }
      return {
        prefix: "الألغاز المحلولة:",
        numberText: String(row.solves),
        suffix: null,
      };
    case "matrix":
      if (row.plays <= 0 || row.bestLevel <= 0) {
        return null;
      }
      return {
        prefix: "أفضل مستوى:",
        numberText: String(row.bestLevel),
        suffix: null,
      };
    case "sudoku":
    case "logic_grid":
      if (row.solves <= 0) {
        return null;
      }
      return {
        prefix: "الألغاز المحلولة:",
        numberText: String(row.solves),
        suffix: null,
      };
    case "n_back":
      if (row.plays <= 0) {
        return null;
      }
      return {
        prefix: "أفضل دقّة:",
        numberText: `${Math.min(100, row.bestScore)}%`,
        suffix: null,
      };
    case "reverse_recall":
      if (row.plays <= 0 || row.bestLength <= 0) {
        return null;
      }
      return {
        prefix: "أفضل طول:",
        numberText: String(row.bestLength),
        suffix: formatArabicCountParts(row.bestLength, "digit").label,
      };
    case "speed_blitz":
      if (row.plays <= 0) {
        return null;
      }
      return {
        prefix: "أفضل نتيجة شخصية:",
        numberText: String(row.bestScore),
        suffix: "نقطة",
      };
    case "roots":
      if (row.solves <= 0) {
        return null;
      }
      return {
        prefix: "الجولات المكتملة:",
        numberText: String(row.solves),
        suffix: null,
      };
  }
}
