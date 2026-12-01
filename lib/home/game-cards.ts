import { getGameProgress, type MeResponse } from "@/lib/api/me";
import type { GameKey } from "@/lib/progression/daily-challenges";

export interface HomeGameCardTagPart {
  readonly text: string;
  readonly bidi?: boolean;
}

export interface HomeGameCardDefinition {
  readonly key: GameKey;
  readonly href: string;
  readonly title: string;
  readonly titleBidi?: boolean;
  readonly description: string;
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

/**
 * Canonical catalog for the Brain Challenge area on the home page (PRD §5.17):
 * seven individual cards in PRD order, ending with the accent-forward Weekend
 * Speed Blitz event card.
 */
export const HOME_GAME_CARDS: readonly HomeGameCardDefinition[] = [
  {
    key: "daily_connections",
    href: "/daily",
    title: "لغز اليوم",
    description: "16 كلمة في أربع مجموعات خفية، ومحاولة واحدة كل يوم.",
    formatTag: [{ text: "محاولة واحدة يوميًا" }],
    featured: false,
    badgeNumber: null,
    badgeUnit: null,
  },
  {
    key: "matrix",
    href: "/matrix",
    title: "ذاكرة المصفوفة",
    description: "راقب البلاطات المضيئة لثانيتين، ثم أعد إنتاجها من ذاكرتك.",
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
    title: "سودوكو الصغير",
    description: "املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.",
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
    key: "speed_blitz",
    href: "/speed-blitz",
    title: "التحدّي السريع",
    description:
      "جولة متواصلة من الأسئلة الذهنية مع نظام الكومبو ولوحة الصدارة الأسبوعية.",
    formatTag: [
      { text: "جولة" },
      { text: "90", bidi: true },
      { text: "ثانية · كومبو" },
    ],
    featured: true,
    badgeNumber: "90",
    badgeUnit: "ثانية",
  },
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
    case "daily_connections":
      if (row.plays <= 0) {
        return null;
      }
      return {
        prefix: "الجولات المسجّلة:",
        numberText: String(row.plays),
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
        suffix: row.bestLength >= 11 ? "رقمًا" : "أرقام",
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
  }
}
