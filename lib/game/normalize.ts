const TASHKEEL_PATTERN = /[\u064B-\u0652\u0670]/g;
const ALEF_VARIANTS_PATTERN = /[أإآ]/g;

/**
 * Normalizes Arabic only for comparison and duplicate detection.
 * Keep this list in sync with PRD §6; the original spelling is never replaced.
 */
export function normalizeArabic(value: string): string {
  return value
    .replace(TASHKEEL_PATTERN, "")
    .replace(ALEF_VARIANTS_PATTERN, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}
