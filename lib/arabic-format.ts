/**
 * Pure Arabic grammar (`تَمييز العدد`), ordinal, and mixed-content bidi
 * formatters with Western 0–9 numerals. Zero React/Next dependencies so pure
 * engines, routes, and components share one source of truth.
 */

export interface ArabicCountForms {
  readonly one: string;
  readonly two: string;
  readonly twoOblique?: string;
  readonly few: string;
  readonly many: string;
  readonly hundred: string;
  readonly zero?: string;
}

export interface ArabicCountParts {
  readonly numberText: string | null;
  readonly label: string;
}

export interface ArabicBidiToken {
  readonly text: string;
  readonly bidi?: boolean;
}

export interface ArabicBidiSegment extends ArabicBidiToken {
  readonly bidi: boolean;
}

export const ARABIC_COUNT_UNITS = {
  day: {
    one: "يوم واحد",
    two: "يومان",
    twoOblique: "يومين",
    few: "أيام",
    many: "يومًا",
    hundred: "يوم",
  },
  emptyCell: {
    one: "خانة فارغة واحدة",
    two: "خانتان فارغتان",
    twoOblique: "خانتين فارغتين",
    few: "خانات فارغة",
    many: "خانةً فارغةً",
    hundred: "خانة فارغة",
  },
  conflictingCell: {
    one: "خلية متعارضة واحدة",
    two: "خليتان متعارضتان",
    twoOblique: "خليتين متعارضتين",
    few: "خلايا متعارضة",
    many: "خليةً متعارضةً",
    hundred: "خلية متعارضة",
  },
  match: {
    one: "ارتباط واحد",
    two: "ارتباطان",
    twoOblique: "ارتباطين",
    few: "ارتباطات",
    many: "ارتباطًا",
    hundred: "ارتباط",
  },
  step: {
    one: "خطوة واحدة",
    two: "خطوتان",
    twoOblique: "خطوتين",
    few: "خطوات",
    many: "خطوةً",
    hundred: "خطوة",
  },
  session: {
    one: "جلسة واحدة",
    two: "جلستان",
    twoOblique: "جلستين",
    few: "جلسات",
    many: "جلسةً",
    hundred: "جلسة",
  },
  solve: {
    one: "حلّ واحد",
    two: "حلّان",
    twoOblique: "حلّين",
    few: "حلول",
    many: "حلًّا",
    hundred: "حلّ",
  },
  decision: {
    one: "قرار واحد",
    two: "قراران",
    twoOblique: "قرارين",
    few: "قرارات",
    many: "قرارًا",
    hundred: "قرار",
  },
  digit: {
    one: "رقم واحد",
    two: "رقمان",
    twoOblique: "رقمين",
    few: "أرقام",
    many: "رقمًا",
    hundred: "رقم",
  },
  attempt: {
    one: "محاولة واحدة",
    two: "محاولتان",
    twoOblique: "محاولتين",
    few: "محاولات",
    many: "محاولةً",
    hundred: "محاولة",
  },
  tile: {
    one: "بلاطة واحدة",
    two: "بلاطتان",
    twoOblique: "بلاطتين",
    few: "بلاطات",
    many: "بلاطةً",
    hundred: "بلاطة",
  },
  stage: {
    one: "مرحلة واحدة",
    two: "مرحلتان",
    twoOblique: "مرحلتين",
    few: "مراحل",
    many: "مرحلةً",
    hundred: "مرحلة",
  },
  mistake: {
    one: "خطأ واحد",
    two: "خطآن",
    twoOblique: "خطأين",
    few: "أخطاء",
    many: "خطأً",
    hundred: "خطأ",
  },
  member: {
    one: "عضو واحد",
    two: "عضوان",
    twoOblique: "عضوين",
    few: "أعضاء",
    many: "عضوًا",
    hundred: "عضو",
  },
  point: {
    one: "نقطة واحدة",
    two: "نقطتان",
    twoOblique: "نقطتين",
    few: "نقاط",
    many: "نقطةً",
    hundred: "نقطة",
  },
} as const satisfies Record<string, ArabicCountForms>;

export type ArabicCountUnit = keyof typeof ARABIC_COUNT_UNITS;

function resolveForms(unit: ArabicCountUnit | ArabicCountForms): ArabicCountForms {
  return typeof unit === "string" ? ARABIC_COUNT_UNITS[unit] : unit;
}

function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) {
    return 0;
  }
  return Math.max(0, Math.floor(count));
}

/**
 * Splits a counted Arabic noun phrase into an optional Western numeral
 * (`numberText`, isolated inside `<bdi>` by UI components) and the matching
 * grammatical noun (`تَمييز العدد`: singular `1`, dual `2`, `3–10` plural,
 * `11–99` accusative singular, `100+` modulo-100 rules).
 */
export function formatArabicCountParts(
  count: number,
  unit: ArabicCountUnit | ArabicCountForms,
  options?: { readonly oblique?: boolean },
): ArabicCountParts {
  const forms = resolveForms(unit);
  const safeCount = normalizeCount(count);

  if (safeCount === 0) {
    return { numberText: "0", label: forms.zero ?? forms.few };
  }
  if (safeCount === 1) {
    return { numberText: null, label: forms.one };
  }
  if (safeCount === 2) {
    return {
      numberText: null,
      label: options?.oblique ? (forms.twoOblique ?? forms.two) : forms.two,
    };
  }

  const mod100 = safeCount % 100;
  if (mod100 >= 3 && mod100 <= 10) {
    return { numberText: String(safeCount), label: forms.few };
  }
  if (mod100 >= 11 && mod100 <= 99) {
    return { numberText: String(safeCount), label: forms.many };
  }
  return { numberText: String(safeCount), label: forms.hundred };
}

/** Formats a counted Arabic phrase as a single plain string. */
export function formatArabicCount(
  count: number,
  unit: ArabicCountUnit | ArabicCountForms,
  options?: { readonly oblique?: boolean },
): string {
  const parts = formatArabicCountParts(count, unit, options);
  return parts.numberText === null ? parts.label : `${parts.numberText} ${parts.label}`;
}

export function formatArabicDays(
  days: number,
  options?: { readonly oblique?: boolean },
): string {
  return formatArabicCount(days, "day", options);
}

export function formatArabicEmptyCells(count: number): string {
  return formatArabicCount(count, "emptyCell");
}

export function formatArabicConflictingCells(count: number): string {
  return formatArabicCount(count, "conflictingCell");
}

export function formatArabicRemainingMatches(count: number): string {
  return formatArabicCount(Math.max(1, normalizeCount(count)), "match");
}

export function formatArabicRemainingSolves(count: number): string {
  return formatArabicCount(Math.max(1, normalizeCount(count)), "solve");
}

export function formatArabicRemainingSessions(count: number): string {
  return formatArabicCount(Math.max(1, normalizeCount(count)), "session");
}

export function formatArabicSteps(
  count: number,
  options?: { readonly oblique?: boolean },
): string {
  return formatArabicCount(count, "step", options);
}

const FEMININE_ORDINALS: Readonly<Record<number, string>> = {
  1: "الأولى",
  2: "الثانية",
  3: "الثالثة",
  4: "الرابعة",
  5: "الخامسة",
  6: "السادسة",
  7: "السابعة",
  8: "الثامنة",
  9: "التاسعة",
  10: "العاشرة",
};

/** Returns a feminine Arabic ordinal for small indices (e.g. `3` → `الثالثة`). */
export function formatArabicOrdinalFeminine(position: number): string {
  const safe = normalizeCount(position);
  return FEMININE_ORDINALS[safe] ?? String(safe);
}

const BIDI_TOKEN_PATTERN =
  /([0-9]+-[A-Za-z]+|[A-Za-z]+(?:-[A-Za-z0-9]+)*|[0-9]+(?:[×.,:][0-9]+)*%?)/g;

/**
 * Splits Arabic text into plain segments and isolated bidi tokens (`3-Back`,
 * `6×6`, `80%`, `00:00`, bare numbers) so mixed LTR/numeric tokens inside RTL
 * sentences render in natural order when wrapped in `<bdi>`.
 */
export function splitArabicBidiTokens(text: string): readonly ArabicBidiSegment[] {
  if (!text) {
    return [];
  }

  const segments: ArabicBidiSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(BIDI_TOKEN_PATTERN)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ text: text.slice(lastIndex, start), bidi: false });
    }
    segments.push({ text: token, bidi: true });
    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), bidi: false });
  }

  return segments;
}
