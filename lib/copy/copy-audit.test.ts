import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";

/**
 * The copy audit (PRD §2, tasks.md 9.3) as a durable guard: the forbidden
 * claim vocabulary, Latin punctuation inside Arabic sentences, and
 * Arabic-Indic digits are scanned over every production source file, and the
 * verbatim disclaimer is pinned byte-for-byte. MSA-only wording cannot be
 * automated and stays a manual review, documented in the task notes.
 */

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const scannedDirectories = ["app", "components", "lib"];
const moduleExtensions = new Set([
  ".cjs",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
  ".ts",
  ".tsx",
]);
const testFilePattern = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

/** PRD §2 verbatim; the exported constant must match it byte-for-byte. */
const PRD_DISCLAIMER =
  "مدارك تحدٍّ ذهني ترفيهي وليس أداة علاجية أو طبية، ولا يَعِد بتحسين الذاكرة أو التركيز.";

/**
 * Claim vocabulary from PRD §2 and its Arabic cognates, matched against
 * tashkeel-stripped text so diacritic variants cannot slip past. The only
 * permitted carrier is the mandated disclaimer itself: every matching line
 * must contain the verbatim string, because it negates the claim in place.
 */
const FORBIDDEN_CLAIM_PATTERN =
  /(علاج|يعالج|شفا|يشفي|يحسن|تحسين|يعزز|تعزيز|يزيد|تنشيط|علمي|مثبت|فرط الحركة|ADHD|يفيد|فائدة|مفيد|يقوي|تقوية)/i;

/** Latin comma, semicolon, and question mark never touch Arabic letters;
 * the ASCII period stays allowed because Arabic sentences end with it. */
const LATIN_PUNCTUATION_ARABIC_PATTERN = /[\u0600-\u06FF][,;?]|[,;?][\u0600-\u06FF]/;

/** Digits are Western 0-9 everywhere (PRD §9); never ٠-٩ or ۰-۹. */
const ARABIC_INDIC_DIGITS_PATTERN = /[٠-٩۰-۹]/;

const TASHKEEL_PATTERN = /[\u064B-\u0652\u0670]/g;

function stripTashkeel(text: string): string {
  return text.replace(TASHKEEL_PATTERN, "");
}

interface ScannedLine {
  readonly path: string;
  readonly line: number;
  readonly text: string;
}

function findProductionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry): string[] => {
      const entryPath = join(directory, entry.name);

      if (entry.isDirectory()) {
        return findProductionFiles(entryPath);
      }

      if (
        !entry.isFile() ||
        !moduleExtensions.has(extname(entry.name)) ||
        testFilePattern.test(entry.name)
      ) {
        return [];
      }

      return [entryPath];
    })
    .sort();
}

function findProductionLines(): ScannedLine[] {
  return scannedDirectories
    .map((directory) => join(projectRoot, directory))
    .flatMap(findProductionFiles)
    .flatMap((filePath) => {
      const displayPath = relative(projectRoot, filePath).split(sep).join("/");
      return readFileSync(filePath, "utf8")
        .split("\n")
        .map((text, index) => ({ path: displayPath, line: index + 1, text }));
    });
}

function findClaimViolations(lines: ScannedLine[]): string[] {
  return lines
    .filter(({ text }) => {
      const stripped = stripTashkeel(text);
      return (
        FORBIDDEN_CLAIM_PATTERN.test(stripped) && !text.includes(MADARIK_DISCLAIMER)
      );
    })
    .map(
      ({ path, line, text }) =>
        `${path}:${line} carries claim vocabulary outside the mandated disclaimer: ${text.trim().slice(0, 80)}`,
    );
}

function findPatternViolations(
  lines: ScannedLine[],
  pattern: RegExp,
  reason: string,
): string[] {
  return lines
    .filter(({ text }) => pattern.test(text))
    .map(({ path, line }) => `${path}:${line} ${reason}`);
}

describe("copy audit (PRD §2)", () => {
  it("keeps the claim vocabulary out of every surface except the negating disclaimer", () => {
    const lines = findProductionLines();

    expect(
      lines.length,
      "Production source lines were found for the scan",
    ).toBeGreaterThan(0);

    const carryingFiles = new Set(
      lines
        .filter(({ text }) => text.includes(MADARIK_DISCLAIMER))
        .map(({ path }) => path),
    );

    expect(
      [...carryingFiles],
      "The verbatim disclaimer must exist in production source",
    ).toContain("lib/disclaimer.ts");

    expect(findClaimViolations(lines)).toEqual([]);
  });

  it("keeps Latin punctuation out of Arabic sentences", () => {
    expect(
      findPatternViolations(
        findProductionLines(),
        LATIN_PUNCTUATION_ARABIC_PATTERN,
        "pairs Latin , ; ? with Arabic letters; use ، ؛ ؟ and keep Latin tokens isolated",
      ),
    ).toEqual([]);
  });

  it("keeps Arabic-Indic digits out of the UI", () => {
    expect(
      findPatternViolations(
        findProductionLines(),
        ARABIC_INDIC_DIGITS_PATTERN,
        "uses Arabic-Indic digits; digits are Western 0-9 everywhere (PRD §9)",
      ),
    ).toEqual([]);
  });

  it("pins the disclaimer byte-for-byte and keeps both mandated surfaces on the shared constant", () => {
    expect(MADARIK_DISCLAIMER).toBe(PRD_DISCLAIMER);

    for (const [surface, source] of [
      ["footer", "components/site-footer.tsx"],
      ["About", "app/about/page.tsx"],
    ] as const) {
      const text = readFileSync(join(projectRoot, source), "utf8");
      expect(
        text,
        `${surface} must render the shared MADARIK_DISCLAIMER constant, never its own copy`,
      ).toContain("MADARIK_DISCLAIMER");
      expect(
        text,
        `${surface} must not inline a second disclaimer string`,
      ).not.toContain("أداة علاجية");
    }
  });
});
