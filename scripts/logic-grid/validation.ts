import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  hasUniqueSolution,
  logicBankItemSchema,
  type LogicBankItem,
  type LogicCategory,
  type LogicContent,
  type LogicRelation,
} from "../../lib/game/logic-grid";
import { normalizeArabic } from "../../lib/game/normalize";

const ARABIC_INDIC_DIGITS_PATTERN = /[٠-٩۰-۹]/;
const ENGLISH_LETTER_PATTERN = /[A-Za-z]/;
const LATIN_PUNCTUATION_ARABIC_PATTERN = /[\u0600-\u06FF][,;?]|[,;?][\u0600-\u06FF]/;
const TASHKEEL_CHAR_PATTERN = /[\u064B-\u0652\u0670]/g;
const TASHKEEL_CLUSTER_PATTERN = /[\u064B-\u0652\u0670]{2,}/g;
const ARABIC_BASE_LETTER_PATTERN = /[\u0621-\u064A]/g;
const TOKEN_SPLIT_PATTERN = /[^\u0621-\u064AA-Za-z0-9]+/;
const ARABIC_PROCLITIC_CHARS = new Set(["و", "ب", "ف", "ك", "ل"]);
const SHADDA = "\u0651";
const MAX_TASHKEEL_DENSITY = 0.35;
const MIN_TASHKEEL_COUNT_FOR_DENSITY_CHECK = 4;

export interface ContentValidationIssue {
  readonly path: string;
  readonly message: string;
}

/** Normalizes Arabic text and collapses whitespace for comparison checks. */
export function normalizeArabicKey(value: string): string {
  return normalizeArabic(value).replace(/\s+/g, " ");
}

function hasInvalidStackedTashkeel(text: string): boolean {
  const clusters = text.match(TASHKEEL_CLUSTER_PATTERN);
  if (!clusters) {
    return false;
  }

  for (const cluster of clusters) {
    if (cluster.length >= 3) {
      return true;
    }
    const first = cluster[0]!;
    const second = cluster[1]!;
    // Two combining marks on one consonant are valid only as shadda + one vowel/tanween.
    if (first === second || (first !== SHADDA && second !== SHADDA)) {
      return true;
    }
  }
  return false;
}

/** Validates Western digits and absence of English/excessive tashkeel on one field. */
export function collectArabicTextIssues(
  text: string,
  fieldPath: string,
): ContentValidationIssue[] {
  const issues: ContentValidationIssue[] = [];

  if (ARABIC_INDIC_DIGITS_PATTERN.test(text)) {
    issues.push({
      path: fieldPath,
      message: "Arabic-Indic digits are not allowed; use Western digits 0-9 (PRD §9)",
    });
  }

  if (ENGLISH_LETTER_PATTERN.test(text)) {
    issues.push({
      path: fieldPath,
      message: "English/Latin characters are not allowed in Arabic puzzle text",
    });
  }

  if (LATIN_PUNCTUATION_ARABIC_PATTERN.test(text)) {
    issues.push({
      path: fieldPath,
      message:
        "Use Arabic punctuation (، ؛ ؟) instead of Latin punctuation in Arabic text",
    });
  }

  if (hasInvalidStackedTashkeel(text)) {
    issues.push({
      path: fieldPath,
      message: "Excessive or invalid stacked tashkeel on a single letter",
    });
  } else {
    const tashkeelCount = text.match(TASHKEEL_CHAR_PATTERN)?.length ?? 0;
    if (tashkeelCount >= MIN_TASHKEEL_COUNT_FOR_DENSITY_CHECK) {
      const baseLetters = text.match(ARABIC_BASE_LETTER_PATTERN)?.length ?? 0;
      if (baseLetters === 0 || tashkeelCount / baseLetters > MAX_TASHKEEL_DENSITY) {
        issues.push({
          path: fieldPath,
          message:
            "Excessive tashkeel density; use minimal disambiguating diacritics only",
        });
      }
    }
  }

  return issues;
}

function matchesWithOptionalProcliticAndTanween(
  token: string,
  base: string,
  allowSingleLetterProclitics: boolean,
): boolean {
  const candidates = [base];
  if (!base.endsWith("ا") && !base.endsWith("ه")) {
    candidates.push(`${base}ا`);
  }

  for (const candidate of candidates) {
    if (token === candidate) {
      return true;
    }
    if (
      allowSingleLetterProclitics &&
      token.length === candidate.length + 1 &&
      ARABIC_PROCLITIC_CHARS.has(token[0]!) &&
      token.slice(1) === candidate
    ) {
      return true;
    }
  }
  return false;
}

function tokenMatchesNormalizedWord(token: string, normalizedWord: string): boolean {
  if (matchesWithOptionalProcliticAndTanween(token, normalizedWord, true)) {
    return true;
  }

  if (normalizedWord.startsWith("ال") && normalizedWord.length >= 4) {
    const stem = normalizedWord.slice(2);
    if (matchesWithOptionalProcliticAndTanween(token, stem, true)) {
      return true;
    }
    if (
      token.startsWith("لل") &&
      matchesWithOptionalProcliticAndTanween(token.slice(2), stem, false)
    ) {
      return true;
    }
    return false;
  }

  // Indefinite noun/adjective item appearing with definite الـ (or للـ) in clue prose.
  const definite = `ال${normalizedWord}`;
  if (
    token === definite ||
    (token.length === definite.length + 1 &&
      "وبفك".includes(token[0]!) &&
      token.slice(1) === definite) ||
    (token.startsWith("لل") && token.slice(2) === normalizedWord)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether a clue sentence mentions an item from its machine relation
 * after Arabic normalization, allowing standard Arabic proclitic prefixes
 * (`و`, `ب`, `ف`, `ك`, `ل`, `لل`), definite-article (`الـ`) variation, and
 * accusative tanween (`ا`), while avoiding false substring collisions.
 */
export function clueMentionsRelationItem(clueText: string, itemText: string): boolean {
  const clueTokens = normalizeArabicKey(clueText)
    .split(TOKEN_SPLIT_PATTERN)
    .filter(Boolean);
  const itemWords = normalizeArabicKey(itemText)
    .split(TOKEN_SPLIT_PATTERN)
    .filter(Boolean);

  if (clueTokens.length === 0 || itemWords.length === 0) {
    return false;
  }

  if (itemWords.length === 1) {
    const targetWord = itemWords[0]!;
    return clueTokens.some((token) => tokenMatchesNormalizedWord(token, targetWord));
  }

  for (let start = 0; start <= clueTokens.length - itemWords.length; start += 1) {
    if (!tokenMatchesNormalizedWord(clueTokens[start]!, itemWords[0]!)) {
      continue;
    }

    let matchedAll = true;
    for (let offset = 1; offset < itemWords.length; offset += 1) {
      const clueToken = clueTokens[start + offset]!;
      const itemWord = itemWords[offset]!;
      const matches =
        offset === itemWords.length - 1
          ? tokenMatchesNormalizedWord(clueToken, itemWord)
          : clueToken === itemWord;
      if (!matches) {
        matchedAll = false;
        break;
      }
    }
    if (matchedAll) {
      return true;
    }
  }

  return false;
}

function relationTargetItems(
  categories: readonly LogicCategory[],
  relation: LogicRelation,
): readonly [
  {
    readonly categoryLabel: string;
    readonly itemIndex: number;
    readonly text: string;
  },
  {
    readonly categoryLabel: string;
    readonly itemIndex: number;
    readonly text: string;
  },
] {
  if (relation.kind === "is" || relation.kind === "isNot") {
    return [
      {
        categoryLabel: categories[0]!.label,
        itemIndex: relation.primary,
        text: categories[0]!.items[relation.primary]!,
      },
      {
        categoryLabel: categories[relation.category]!.label,
        itemIndex: relation.item,
        text: categories[relation.category]!.items[relation.item]!,
      },
    ];
  }

  return [
    {
      categoryLabel: categories[relation.categoryA]!.label,
      itemIndex: relation.itemA,
      text: categories[relation.categoryA]!.items[relation.itemA]!,
    },
    {
      categoryLabel: categories[relation.categoryB]!.label,
      itemIndex: relation.itemB,
      text: categories[relation.categoryB]!.items[relation.itemB]!,
    },
  ];
}

/**
 * Checks per-puzzle Arabic text rules (Western digits, no English, no
 * excessive tashkeel) and clue-text ↔ relation term matching.
 */
export function collectLogicContentIssues(
  content: LogicContent,
): ContentValidationIssue[] {
  const issues: ContentValidationIssue[] = [];

  issues.push(...collectArabicTextIssues(content.payload.title, "payload.title"));

  content.payload.categories.forEach((category, categoryIndex) => {
    issues.push(
      ...collectArabicTextIssues(
        category.label,
        `payload.categories.${categoryIndex}.label`,
      ),
    );
    category.items.forEach((itemText, itemIndex) => {
      issues.push(
        ...collectArabicTextIssues(
          itemText,
          `payload.categories.${categoryIndex}.items.${itemIndex}`,
        ),
      );
    });
  });

  content.payload.clues.forEach((clue, clueIndex) => {
    const cluePath = `payload.clues.${clueIndex}.text`;
    issues.push(...collectArabicTextIssues(clue.text, cluePath));

    const targets = relationTargetItems(content.payload.categories, clue.relation);
    for (const target of targets) {
      if (!clueMentionsRelationItem(clue.text, target.text)) {
        issues.push({
          path: cluePath,
          message: `Clue ${clueIndex + 1} (${clue.relation.kind}) references "${target.text}" (${target.categoryLabel}[${target.itemIndex}]), which was not found in clue text "${clue.text}"`,
        });
      }
    }
  });

  return issues;
}

export interface LogicFileInput {
  readonly filePath: string;
  readonly input: unknown;
}

export interface ValidationIssue {
  readonly filePath: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidatedLogicFile {
  readonly filePath: string;
  readonly item: LogicBankItem;
}

export interface LogicValidationReport {
  readonly fileCount: number;
  readonly items: readonly ValidatedLogicFile[];
  readonly issues: readonly ValidationIssue[];
}

function formatIssuePath(issuePath: readonly PropertyKey[]): string {
  return issuePath.length > 0 ? issuePath.map(String).join(".") : "<root>";
}

function solutionFingerprint(item: LogicBankItem): string {
  return JSON.stringify([item.size, item.solution]);
}

function payloadFingerprint(item: LogicBankItem): string {
  return JSON.stringify([item.size, item.payload]);
}

/**
 * Validates parsed draft items with the Zod contract (which already proves
 * every clue holds on the stored solution), then applies the bank rules a
 * schema cannot express: exhaustive uniqueness (PRD §6), unique normalized
 * titles, clue-text ↔ relation term matching, Western digits, no English or
 * excessive tashkeel, and duplicate UUIDs, solutions, or payloads across files.
 */
export function createLogicValidationReport(
  files: readonly LogicFileInput[],
): LogicValidationReport {
  const issues: ValidationIssue[] = [];
  const items: ValidatedLogicFile[] = [];
  const firstId = new Map<string, string>();
  const firstSolution = new Map<string, string>();
  const firstNormalizedTitle = new Map<string, string>();
  const firstPayload = new Map<string, string>();

  for (const file of files) {
    const parsed = logicBankItemSchema.safeParse(file.input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({
          filePath: file.filePath,
          path: formatIssuePath(issue.path),
          message: issue.message,
        });
      }
      continue;
    }

    const item = parsed.data;

    const idKey = item.id.toLowerCase();
    const previousIdFile = firstId.get(idKey);
    if (previousIdFile) {
      issues.push({
        filePath: file.filePath,
        path: "id",
        message: `Duplicate puzzle UUID; already used by ${previousIdFile}`,
      });
    } else {
      firstId.set(idKey, file.filePath);
    }

    const solutionKey = solutionFingerprint(item);
    const previousSolutionFile = firstSolution.get(solutionKey);
    if (previousSolutionFile) {
      issues.push({
        filePath: file.filePath,
        path: "solution",
        message: `Duplicate solution grid; already used by ${previousSolutionFile}`,
      });
    } else {
      firstSolution.set(solutionKey, file.filePath);
    }

    const titleKey = normalizeArabicKey(item.payload.title);
    const previousTitleFile = firstNormalizedTitle.get(titleKey);
    if (previousTitleFile) {
      issues.push({
        filePath: file.filePath,
        path: "payload.title",
        message: `Duplicate normalized title "${item.payload.title}" (normalized: "${titleKey}"); already used by ${previousTitleFile}`,
      });
    } else {
      firstNormalizedTitle.set(titleKey, file.filePath);
    }

    const payloadKey = payloadFingerprint(item);
    const previousPayloadFile = firstPayload.get(payloadKey);
    if (previousPayloadFile) {
      issues.push({
        filePath: file.filePath,
        path: "payload",
        message: `Duplicate puzzle content; already used by ${previousPayloadFile}`,
      });
    } else {
      firstPayload.set(payloadKey, file.filePath);
    }

    for (const contentIssue of collectLogicContentIssues(item)) {
      issues.push({
        filePath: file.filePath,
        path: contentIssue.path,
        message: contentIssue.message,
      });
    }

    if (!hasUniqueSolution({ size: item.size, clues: item.payload.clues })) {
      issues.push({
        filePath: file.filePath,
        path: "payload.clues",
        message: "Clues do not determine a unique solution (enumerated count ≠ 1)",
      });
    }

    items.push({ filePath: file.filePath, item });
  }

  return { fileCount: files.length, items, issues };
}

async function listJsonFiles(inputPath: string): Promise<string[]> {
  let inputStat;
  try {
    inputStat = await stat(inputPath);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      throw new Error(`Logic grid path does not exist: ${inputPath}`);
    }
    throw error;
  }

  if (inputStat.isFile()) {
    return [inputPath];
  }
  if (!inputStat.isDirectory()) {
    throw new Error(`Logic grid path is not a file or directory: ${inputPath}`);
  }

  return (await readdir(inputPath))
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort()
    .map((fileName) => path.join(inputPath, fileName));
}

/** Reads one JSON draft file or all JSON files in a directory. */
export async function validateLogicPath(
  inputPath: string,
): Promise<LogicValidationReport> {
  const filePaths = await listJsonFiles(inputPath);
  if (filePaths.length === 0) {
    return {
      fileCount: 0,
      items: [],
      issues: [
        {
          filePath: inputPath,
          path: "<root>",
          message: "No JSON logic grid files were found",
        },
      ],
    };
  }

  const loaded = await Promise.all(
    filePaths.map(
      async (
        filePath,
      ): Promise<
        | { readonly kind: "file"; readonly filePath: string; readonly input: unknown }
        | {
            readonly kind: "issue";
            readonly filePath: string;
            readonly message: string;
          }
      > => {
        try {
          const text = await readFile(filePath, "utf8");
          return {
            kind: "file",
            filePath,
            input: JSON.parse(text.replace(/^\uFEFF/, "")) as unknown,
          };
        } catch (error) {
          const message =
            error instanceof SyntaxError
              ? `Invalid JSON: ${error.message}`
              : `Unable to read file: ${error instanceof Error ? error.message : String(error)}`;
          return { kind: "issue", filePath, message };
        }
      },
    ),
  );

  const files: LogicFileInput[] = [];
  const readIssues: ValidationIssue[] = [];
  for (const file of loaded) {
    if (file.kind === "issue") {
      readIssues.push({
        filePath: file.filePath,
        path: "<root>",
        message: file.message,
      });
    } else {
      files.push({ filePath: file.filePath, input: file.input });
    }
  }

  const report = createLogicValidationReport(files);
  return {
    fileCount: filePaths.length,
    items: report.items,
    issues: [...readIssues, ...report.issues],
  };
}

/** Formats deterministic operator-facing lines for a validation report. */
export function formatLogicValidationReport(
  report: LogicValidationReport,
  baseDirectory: string = process.cwd(),
): string[] {
  if (report.issues.length === 0) {
    return [
      `Logic grid validation passed: ${report.items.length} puzzle(s) across ${report.fileCount} file(s).`,
    ];
  }

  const lines = [
    `Logic grid validation failed: ${report.issues.length} issue(s) across ${report.fileCount} file(s).`,
  ];
  for (const issue of report.issues) {
    const displayPath = path.relative(baseDirectory, issue.filePath) || issue.filePath;
    lines.push(`  - ${displayPath} [${issue.path}]: ${issue.message}`);
  }
  return lines;
}
