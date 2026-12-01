import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";

/**
 * The copy audit (PRD §2, §5.18; tasks.md P7.4) as a durable guard: the
 * forbidden claim vocabulary (zero-tolerance — no carrier line remains in
 * Phase 2), retired no-sign-up claims, Latin punctuation inside Arabic
 * sentences, and Arabic-Indic digits are scanned over every production source
 * file, while the pinned platform description and home hero are checked
 * byte-for-byte. MSA-only wording cannot be automated and stays a manual
 * review.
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

/** PRD §2, §5.18 verbatim; MADARIK_DISCLAIMER must match byte-for-byte. */
const PINNED_PLATFORM_DESCRIPTION =
  "مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير";

/** PRD §2, §5.18 verbatim; the home hero subtitle must match byte-for-byte. */
const PINNED_HOME_HERO = "تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى";

/**
 * Claim vocabulary from PRD §2 and its Arabic cognates, matched against
 * tashkeel-stripped text so diacritic variants cannot slip past. Zero
 * tolerance: Phase 2 has no carrier disclaimer line.
 */
const FORBIDDEN_CLAIM_PATTERN =
  /(علاج|يعالج|شفا|يشفي|يحسن|تحسين|يعزز|تعزيز|يزيد|تنشيط|علمي|مثبت|فرط الحركة|ADHD|يفيد|فائدة|مفيد|يقوي|تقوية)/i;

/** Retired Phase 1 no-sign-up phrasing (PRD §2, §5.18), matched after tashkeel stripping. */
const RETIRED_NO_SIGNUP_PATTERN = /بلا\s+تسجيل/;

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

function findPatternViolations(
  lines: ScannedLine[],
  pattern: RegExp,
  reason: string,
  options?: { readonly normalizeTashkeel?: boolean },
): string[] {
  return lines
    .filter(({ text }) => {
      const target = options?.normalizeTashkeel ? stripTashkeel(text) : text;
      return pattern.test(target);
    })
    .map(
      ({ path, line, text }) =>
        `${path}:${line} ${reason}: ${text.trim().slice(0, 80)}`,
    );
}

describe("copy audit (PRD §2, §5.18)", () => {
  it("keeps the claim vocabulary completely out of production code (zero tolerance)", () => {
    const lines = findProductionLines();

    expect(
      lines.length,
      "Production source lines were found for the scan",
    ).toBeGreaterThan(0);

    expect(
      findPatternViolations(
        lines,
        FORBIDDEN_CLAIM_PATTERN,
        "carries forbidden claim vocabulary (PRD §2)",
        { normalizeTashkeel: true },
      ),
    ).toEqual([]);
  });

  it("keeps retired no-sign-up claims out of production code", () => {
    expect(
      findPatternViolations(
        findProductionLines(),
        RETIRED_NO_SIGNUP_PATTERN,
        "carries retired no-sign-up wording (PRD §2, §5.18)",
        { normalizeTashkeel: true },
      ),
    ).toEqual([]);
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

  it("pins the platform description and home hero byte-for-byte and mandates the shared constant", () => {
    expect(MADARIK_DISCLAIMER).toBe(PINNED_PLATFORM_DESCRIPTION);

    const homeText = readFileSync(join(projectRoot, "app/page.tsx"), "utf8");
    expect(
      homeText,
      "app/page.tsx must render the pinned PRD §2 home hero byte-for-byte",
    ).toContain(PINNED_HOME_HERO);

    for (const [surface, source] of [
      ["footer", "components/site-footer.tsx"],
      ["About", "app/about/page.tsx"],
      ["root layout", "app/layout.tsx"],
    ] as const) {
      const text = readFileSync(join(projectRoot, source), "utf8");
      expect(
        text,
        `${surface} must consume the shared MADARIK_DISCLAIMER constant, never its own copy`,
      ).toContain("MADARIK_DISCLAIMER");
      expect(
        text,
        `${surface} must not hardcode a duplicate copy of the pinned platform description`,
      ).not.toContain(PINNED_PLATFORM_DESCRIPTION);
    }
  });
});
