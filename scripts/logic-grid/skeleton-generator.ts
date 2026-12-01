import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

import {
  LOGIC_CLUE_COUNT_RANGES,
  LOGIC_GRID_SIZES,
  checkSolution,
  clueHolds,
  hasUniqueSolution,
  isPermutation,
  logicSizeSchema,
  type LogicBankItem,
  type LogicCategory,
  type LogicClue,
  type LogicGridSize,
  type LogicRelation,
} from "../../lib/game/logic-grid";
import { shuffle, type RandomSource } from "../../lib/game/shuffle";
import { DEFAULT_LOGIC_DRAFT_DIRECTORY, buildPlaceholderCategories } from "./scaffold";

const MAX_SOLUTION_SAMPLING_FACTOR = 50;
const MAX_SOLUTION_SAMPLING_OFFSET = 100;
const MAX_RELATION_MINIMIZATION_ATTEMPTS = 24;

type RelationKind = LogicRelation["kind"];

interface SolverSpaceCacheEntry {
  readonly assignments: readonly (readonly (readonly number[])[])[];
  readonly wordCount: number;
  readonly relationMasks: Map<string, Uint32Array>;
}

const solverSpaceCache = new Map<LogicGridSize, SolverSpaceCacheEntry>();

const existingSolutionRecordSchema = z
  .object({
    size: logicSizeSchema,
    solution: z.array(z.array(z.number().int())),
  })
  .superRefine((value, context) => {
    if (value.solution.length !== value.size - 1) {
      context.addIssue({
        code: "custom",
        message: `Solution must hold ${value.size - 1} row(s)`,
        path: ["solution"],
      });
      return;
    }
    for (let rowIndex = 0; rowIndex < value.solution.length; rowIndex += 1) {
      if (!isPermutation(value.solution[rowIndex]!, value.size)) {
        context.addIssue({
          code: "custom",
          message: `Solution row ${rowIndex} must be a permutation of 0..${value.size - 1}`,
          path: ["solution", rowIndex],
        });
      }
    }
  });

/** Creates a deterministic PRNG returning finite numbers in [0, 1). */
export function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Canonical fingerprint matching validation.ts duplicate-solution checks. */
export function logicSolutionFingerprint(
  size: LogicGridSize,
  solution: readonly (readonly number[])[],
): string {
  return JSON.stringify([size, solution]);
}

function buildPermutations(size: LogicGridSize): readonly (readonly number[])[] {
  const results: number[][] = [];
  const permute = (current: number[], remaining: readonly number[]): void => {
    if (remaining.length === 0) {
      results.push([...current]);
      return;
    }
    for (let index = 0; index < remaining.length; index += 1) {
      current.push(remaining[index]!);
      permute(
        current,
        remaining.filter((_, position) => position !== index),
      );
      current.pop();
    }
  };
  permute(
    [],
    Array.from({ length: size }, (_, index) => index),
  );
  return results;
}

function enumerateAllSolutions(size: LogicGridSize): number[][][] {
  const permutations = buildPermutations(size);
  const rowCount = size - 1;
  const solutions: number[][][] = [];
  const current: (readonly number[])[] = Array.from({ length: rowCount }, () => []);

  const walk = (depth: number): void => {
    if (depth === rowCount) {
      solutions.push(current.map((row) => [...row]));
      return;
    }
    for (const row of permutations) {
      current[depth] = row;
      walk(depth + 1);
    }
  };

  walk(0);
  return solutions;
}

function getSolverSpace(size: LogicGridSize): SolverSpaceCacheEntry {
  const cached = solverSpaceCache.get(size);
  if (cached) {
    return cached;
  }

  const assignments = enumerateAllSolutions(size);
  const entry: SolverSpaceCacheEntry = {
    assignments,
    wordCount: Math.ceil(assignments.length / 32),
    relationMasks: new Map(),
  };
  solverSpaceCache.set(size, entry);
  return entry;
}

function relationCacheKey(relation: LogicRelation): string {
  if (relation.kind === "is" || relation.kind === "isNot") {
    return `${relation.kind}:${relation.category}:${relation.item}:${relation.primary}`;
  }
  return `${relation.kind}:${relation.categoryA}:${relation.itemA}:${relation.categoryB}:${relation.itemB}`;
}

function getRelationBitmask(
  space: SolverSpaceCacheEntry,
  relation: LogicRelation,
): Uint32Array {
  const key = relationCacheKey(relation);
  const cached = space.relationMasks.get(key);
  if (cached) {
    return cached;
  }

  const mask = new Uint32Array(space.wordCount);
  for (let index = 0; index < space.assignments.length; index += 1) {
    if (clueHolds({ relation }, space.assignments[index]!)) {
      const wordIndex = index >>> 5;
      mask[wordIndex] = (mask[wordIndex] ?? 0) | (1 << (index & 31));
    }
  }
  space.relationMasks.set(key, mask);
  return mask;
}

function isUniqueMaskedSubset(
  masks: readonly Uint32Array[],
  active: readonly boolean[],
  skipIndex: number,
  wordCount: number,
): boolean {
  let activeCount = 0;
  for (let index = 0; index < masks.length; index += 1) {
    if (index !== skipIndex && active[index]) {
      activeCount += 1;
    }
  }
  if (activeCount === 0) {
    return false;
  }

  let hits = 0;
  for (let wordIndex = 0; wordIndex < wordCount; wordIndex += 1) {
    let word = -1;
    for (let index = 0; index < masks.length; index += 1) {
      if (index === skipIndex || !active[index]) {
        continue;
      }
      word &= masks[index]![wordIndex]!;
      if (word === 0) {
        break;
      }
    }
    if (word !== 0) {
      const unsigned = word >>> 0;
      if ((unsigned & (unsigned - 1)) !== 0) {
        return false;
      }
      hits += 1;
      if (hits >= 2) {
        return false;
      }
    }
  }

  return hits === 1;
}

/**
 * Reads `[size, solution]` fingerprints from every `.json` file across the
 * given directories, including un-authored scaffold/skeleton drafts whose clue
 * texts are still empty. Missing directories (`ENOENT`) yield no entries.
 */
export async function readExistingLogicSolutions(
  directories: readonly string[],
): Promise<Set<string>> {
  const fingerprints = new Set<string>();
  const uniqueDirectories = [...new Set(directories.map((dir) => path.resolve(dir)))];

  for (const directory of uniqueDirectories) {
    let fileNames: string[];
    try {
      fileNames = await readdir(directory);
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        continue;
      }
      throw error;
    }

    const jsonFileNames = fileNames
      .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
      .sort();

    for (const fileName of jsonFileNames) {
      const filePath = path.join(directory, fileName);
      let input: unknown;
      try {
        const raw = await readFile(filePath, "utf8");
        input = JSON.parse(raw.replace(/^\uFEFF/, "")) as unknown;
      } catch (error) {
        throw new Error(`Invalid existing logic grid JSON: ${filePath}`, {
          cause: error,
        });
      }

      const parsed = existingSolutionRecordSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(
          `Invalid existing logic grid solution in ${filePath}:\n${z.prettifyError(parsed.error)}`,
        );
      }

      fingerprints.add(
        logicSolutionFingerprint(parsed.data.size, parsed.data.solution),
      );
    }
  }

  return fingerprints;
}

/**
 * Picks `count` distinct random solution grids of `size` that do not appear in
 * `usedSolutions`. Updates `usedSolutions` only after all grids succeed.
 */
export function generateUnusedSolutions(
  size: LogicGridSize,
  count: number,
  usedSolutions: ReadonlySet<string>,
  random: RandomSource = Math.random,
): number[][][] {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("count must be a positive integer.");
  }

  if (size === 3) {
    const allSolutions = enumerateAllSolutions(3);
    const unused = allSolutions.filter(
      (solution) => !usedSolutions.has(logicSolutionFingerprint(3, solution)),
    );
    if (unused.length < count) {
      throw new Error(
        `Only ${unused.length} unused 3×3 solution grid(s) remain out of ${allSolutions.length}; cannot generate ${count} new skeleton(s).`,
      );
    }
    return shuffle(unused, random).slice(0, count);
  }

  const baseItems = Array.from({ length: size }, (_, index) => index);
  const pickedFingerprints = new Set<string>(usedSolutions);
  const picked: number[][][] = [];
  const maxAttempts =
    count * MAX_SOLUTION_SAMPLING_FACTOR + MAX_SOLUTION_SAMPLING_OFFSET;

  for (let attempt = 0; picked.length < count && attempt < maxAttempts; attempt += 1) {
    const solution = Array.from({ length: size - 1 }, () => shuffle(baseItems, random));
    const fingerprint = logicSolutionFingerprint(size, solution);
    if (pickedFingerprints.has(fingerprint)) {
      continue;
    }
    pickedFingerprints.add(fingerprint);
    picked.push(solution);
  }

  if (picked.length < count) {
    throw new Error(
      `Only found ${picked.length} unused ${size}×${size} solution grid(s) after ${maxAttempts} attempts.`,
    );
  }

  return picked;
}

/** Enumerates every canonical `is`, `isNot`, `together`, and `apart` relation true on `solution`. */
export function enumerateTrueRelations(
  size: LogicGridSize,
  solution: readonly (readonly number[])[],
): LogicRelation[] {
  const relations: LogicRelation[] = [];

  for (let category = 1; category < size; category += 1) {
    const row = solution[category - 1]!;
    for (let item = 0; item < size; item += 1) {
      const assignedPrimary = row[item]!;
      relations.push({
        kind: "is",
        category,
        item,
        primary: assignedPrimary,
      });
      for (let primary = 0; primary < size; primary += 1) {
        if (primary !== assignedPrimary) {
          relations.push({
            kind: "isNot",
            category,
            item,
            primary,
          });
        }
      }
    }
  }

  for (let categoryA = 1; categoryA < size - 1; categoryA += 1) {
    const rowA = solution[categoryA - 1]!;
    for (let categoryB = categoryA + 1; categoryB < size; categoryB += 1) {
      const rowB = solution[categoryB - 1]!;
      for (let itemA = 0; itemA < size; itemA += 1) {
        for (let itemB = 0; itemB < size; itemB += 1) {
          relations.push({
            kind: rowA[itemA] === rowB[itemB] ? "together" : "apart",
            categoryA,
            itemA,
            categoryB,
            itemB,
          });
        }
      }
    }
  }

  return relations;
}

function buildDeletionOrdering(
  trueRelations: readonly LogicRelation[],
  size: LogicGridSize,
  attempt: number,
  random: RandomSource,
): LogicRelation[] {
  const buckets: Record<RelationKind, LogicRelation[]> = {
    is: shuffle(
      trueRelations.filter((relation) => relation.kind === "is"),
      random,
    ),
    isNot: shuffle(
      trueRelations.filter((relation) => relation.kind === "isNot"),
      random,
    ),
    together: shuffle(
      trueRelations.filter((relation) => relation.kind === "together"),
      random,
    ),
    apart: shuffle(
      trueRelations.filter((relation) => relation.kind === "apart"),
      random,
    ),
  };

  // Fallback ordering on the final attempt guarantees <= size*(size-1) clues (inside window).
  if (attempt === MAX_RELATION_MINIMIZATION_ATTEMPTS - 1) {
    return [
      ...shuffle([...buckets.isNot, ...buckets.apart, ...buckets.together], random),
      ...buckets.is,
    ];
  }

  const tailQuota: Record<RelationKind, number> =
    size === 3
      ? { is: 1, together: 2, isNot: 1, apart: 1 }
      : { is: 3, together: 4, isNot: 2, apart: 1 };

  const takeFromBucket = (kind: RelationKind, count: number) => ({
    tail: buckets[kind].slice(0, count),
    head: buckets[kind].slice(count),
  });

  const isSplit = takeFromBucket("is", tailQuota.is);
  const togetherSplit = takeFromBucket("together", tailQuota.together);
  const isNotSplit = takeFromBucket("isNot", tailQuota.isNot);
  const apartSplit = takeFromBucket("apart", tailQuota.apart);

  const head = shuffle(
    [...isSplit.head, ...togetherSplit.head, ...isNotSplit.head, ...apartSplit.head],
    random,
  );
  const relationalTail = shuffle(
    [...togetherSplit.tail, ...isNotSplit.tail, ...apartSplit.tail],
    random,
  );

  // Alternate placing protected `is` clues before vs. mixed with relational clues
  // so both rich negative/relational sets and direct anchors appear naturally.
  const tail =
    attempt % 2 === 0
      ? [...isSplit.tail, ...relationalTail]
      : shuffle([...isSplit.tail, ...relationalTail], random);

  return [...head, ...tail];
}

function minimizeOrderedRelations(
  space: SolverSpaceCacheEntry,
  ordered: readonly LogicRelation[],
): LogicRelation[] {
  const masks = ordered.map((relation) => getRelationBitmask(space, relation));
  const active = Array.from({ length: ordered.length }, () => true);

  for (let index = 0; index < ordered.length; index += 1) {
    if (isUniqueMaskedSubset(masks, active, index, space.wordCount)) {
      active[index] = false;
    }
  }

  return ordered.filter((_, index) => active[index]);
}

function scoreRelationSet(
  relations: readonly LogicRelation[],
  size: LogicGridSize,
): { readonly score: number; readonly ideal: boolean } {
  const kinds = new Set(relations.map((relation) => relation.kind));
  const hasPositive = kinds.has("is") || kinds.has("together");
  const hasNegative = kinds.has("isNot") || kinds.has("apart");
  const targetCount = size === 3 ? 4 : 9;
  const sweetMin = size === 3 ? 3 : 7;
  const sweetMax = size === 3 ? 6 : 12;
  const inSweetSpot = relations.length >= sweetMin && relations.length <= sweetMax;

  const score =
    kinds.size * 100 +
    (hasPositive && hasNegative ? 30 : 0) +
    (inSweetSpot ? 20 : 0) -
    Math.abs(relations.length - targetCount);

  return {
    score,
    ideal: kinds.size >= 3 && hasPositive && hasNegative && inSweetSpot,
  };
}

function verifyMinimalUniqueRelations(
  size: LogicGridSize,
  solution: readonly (readonly number[])[],
  relations: readonly LogicRelation[],
): void {
  const range = LOGIC_CLUE_COUNT_RANGES[size]!;
  if (relations.length < range.min || relations.length > range.max) {
    throw new Error(
      `Minimized relation count ${relations.length} is outside ${range.min}–${range.max} for ${size}×${size}.`,
    );
  }

  const clues = relations.map((relation) => ({ relation }));
  if (!checkSolution({ size, payload: { clues }, solution })) {
    throw new Error("Generated skeleton relations do not hold on the target solution.");
  }
  if (!hasUniqueSolution({ size, clues })) {
    throw new Error("Generated skeleton relations do not have a unique solution.");
  }

  for (let index = 0; index < clues.length; index += 1) {
    const withoutOne = clues.filter((_, position) => position !== index);
    if (hasUniqueSolution({ size, clues: withoutOne })) {
      throw new Error(
        `Generated skeleton relation ${index} is redundant (removing it preserves uniqueness).`,
      );
    }
  }
}

/**
 * Builds a minimal, irredundant set of relations for `solution` within
 * `LOGIC_CLUE_COUNT_RANGES[size]`, verified with `countSolutions(..., 2) === 1`.
 */
export function generateMinimalRelationSet(
  size: LogicGridSize,
  solution: readonly (readonly number[])[],
  random: RandomSource = Math.random,
): LogicRelation[] {
  const range = LOGIC_CLUE_COUNT_RANGES[size]!;
  const space = getSolverSpace(size);
  const trueRelations = enumerateTrueRelations(size, solution);

  let bestCandidate: {
    readonly relations: LogicRelation[];
    readonly score: number;
  } | null = null;

  for (let attempt = 0; attempt < MAX_RELATION_MINIMIZATION_ATTEMPTS; attempt += 1) {
    const ordered = buildDeletionOrdering(trueRelations, size, attempt, random);
    const minimized = minimizeOrderedRelations(space, ordered);
    if (minimized.length < range.min || minimized.length > range.max) {
      continue;
    }

    const evaluation = scoreRelationSet(minimized, size);
    if (!bestCandidate || evaluation.score > bestCandidate.score) {
      bestCandidate = { relations: minimized, score: evaluation.score };
    }
    if (evaluation.ideal) {
      break;
    }
  }

  if (!bestCandidate) {
    throw new Error(
      `Unable to build a minimal ${size}×${size} relation set within ${range.min}–${range.max} clues.`,
    );
  }

  const presented = shuffle(bestCandidate.relations, random);
  verifyMinimalUniqueRelations(size, solution, presented);
  return presented;
}

function getCategoryLabel(
  categories: readonly LogicCategory[],
  categoryIndex: number,
): string {
  return categories[categoryIndex]?.label ?? `الفئة ${categoryIndex + 1}`;
}

function getItemName(
  categories: readonly LogicCategory[],
  categoryIndex: number,
  itemIndex: number,
): string {
  return (
    categories[categoryIndex]?.items[itemIndex] ??
    `عنصر ${categoryIndex + 1}-${itemIndex + 1}`
  );
}

/**
 * Formats one machine relation into a clear Arabic description showing both
 * display names and exact 0-based indices so offline authoring never swaps them.
 */
export function formatRelationDescription(
  relation: LogicRelation,
  categories: readonly LogicCategory[],
): string {
  const primaryLabel = getCategoryLabel(categories, 0);

  switch (relation.kind) {
    case "is": {
      const catLabel = getCategoryLabel(categories, relation.category);
      const itemName = getItemName(categories, relation.category, relation.item);
      const primaryName = getItemName(categories, 0, relation.primary);
      return `«${itemName}» (${catLabel}، cat=${relation.category}, item=${relation.item}) يرتبط بـ «${primaryName}» (${primaryLabel}، primary=${relation.primary})`;
    }
    case "isNot": {
      const catLabel = getCategoryLabel(categories, relation.category);
      const itemName = getItemName(categories, relation.category, relation.item);
      const primaryName = getItemName(categories, 0, relation.primary);
      return `«${itemName}» (${catLabel}، cat=${relation.category}, item=${relation.item}) لا يرتبط بـ «${primaryName}» (${primaryLabel}، primary=${relation.primary})`;
    }
    case "together": {
      const catALabel = getCategoryLabel(categories, relation.categoryA);
      const itemAName = getItemName(categories, relation.categoryA, relation.itemA);
      const catBLabel = getCategoryLabel(categories, relation.categoryB);
      const itemBName = getItemName(categories, relation.categoryB, relation.itemB);
      return `«${itemAName}» (${catALabel}، catA=${relation.categoryA}, itemA=${relation.itemA}) و«${itemBName}» (${catBLabel}، catB=${relation.categoryB}, itemB=${relation.itemB}) ينتميان للشخص نفسه`;
    }
    case "apart": {
      const catALabel = getCategoryLabel(categories, relation.categoryA);
      const itemAName = getItemName(categories, relation.categoryA, relation.itemA);
      const catBLabel = getCategoryLabel(categories, relation.categoryB);
      const itemBName = getItemName(categories, relation.categoryB, relation.itemB);
      return `«${itemAName}» (${catALabel}، catA=${relation.categoryA}, itemA=${relation.itemA}) و«${itemBName}» (${catBLabel}، catB=${relation.categoryB}, itemB=${relation.itemB}) لا ينتميان للشخص نفسه`;
    }
  }
}

/** Formats the solution mapping both by primary item and as the raw `solution` grid. */
export function formatSkeletonSolutionLines(draft: LogicBankItem): string[] {
  const [primary, ...rest] = draft.payload.categories;
  const lines: string[] = [];

  for (let primaryIndex = 0; primaryIndex < draft.size; primaryIndex += 1) {
    const assigned = rest
      .map((category, categoryOffset) => {
        const itemIndex = draft.solution[categoryOffset]!.indexOf(primaryIndex);
        return `${category.label}: ${category.items[itemIndex]!} (item=${itemIndex})`;
      })
      .join(" | ");
    lines.push(
      `- ${primary!.items[primaryIndex]!} (primary=${primaryIndex}): ${assigned}`,
    );
  }

  lines.push(`- مصفوفة solution: ${JSON.stringify(draft.solution)}`);
  return lines;
}

/** Formats a complete offline authoring guide for one skeleton draft. */
export function formatSkeletonGuide(
  draft: LogicBankItem,
  displayPath?: string,
): string[] {
  const headerPath = displayPath ? ` (${displayPath})` : "";
  const lines: string[] = [
    `### ${draft.size}×${draft.size} — ${draft.id}${headerPath}`,
    `عدد البنود: ${draft.payload.clues.length}`,
    "الفئات المبدئية:",
  ];

  draft.payload.categories.forEach((category, categoryIndex) => {
    lines.push(`- [${categoryIndex}] ${category.label}: ${category.items.join("، ")}`);
  });

  lines.push("الحل:");
  lines.push(...formatSkeletonSolutionLines(draft));

  lines.push("وصف العلاقات (لتأليف البنود الفصيحة دون خلط الفهارس):");
  draft.payload.clues.forEach((clue: LogicClue, index) => {
    lines.push(
      `${index + 1}. [${clue.relation.kind}] ${formatRelationDescription(clue.relation, draft.payload.categories)}`,
    );
  });

  return lines;
}

/** Formats a combined Markdown guide document for a batch of skeleton drafts. */
export function formatBatchSkeletonGuides(
  entries: readonly { readonly item: LogicBankItem; readonly filePath: string }[],
  baseDirectory: string = process.cwd(),
): string {
  const sections: string[] = [
    "# دليل تأليف هياكل الألغاز المنطقية",
    "",
    `إجمالي الهياكل: ${entries.length}`,
  ];

  for (const entry of entries) {
    const relativePath = path.relative(baseDirectory, entry.filePath) || entry.filePath;
    sections.push("", ...formatSkeletonGuide(entry.item, relativePath));
  }

  return `${sections.join("\n")}\n`;
}

/** Builds a draft `LogicBankItem` from a verified solution and minimal relation set. */
export function buildSkeletonDraft(options: {
  readonly id?: string;
  readonly size: LogicGridSize;
  readonly solution: number[][];
  readonly relations: readonly LogicRelation[];
}): LogicBankItem {
  return {
    id: options.id ?? randomUUID(),
    size: options.size,
    payload: {
      title: "عنوان اللغز",
      categories: buildPlaceholderCategories(options.size),
      clues: options.relations.map((relation) => ({
        text: "",
        relation,
      })),
    },
    solution: options.solution.map((row) => [...row]),
  };
}

export interface GenerateLogicSkeletonsOptions {
  readonly size: LogicGridSize;
  readonly count?: number;
  readonly outputDirectory?: string;
  readonly existingDraftsDirectory?: string;
  readonly guideFilePath?: string;
  readonly random?: RandomSource;
  readonly createId?: () => string;
}

export interface GenerateLogicSkeletonsResult {
  readonly filePaths: readonly string[];
  readonly items: readonly LogicBankItem[];
  readonly guides: readonly (readonly string[])[];
  readonly guideFilePath?: string;
}

/**
 * Generates `count` unique-solution Logic Grid skeletons offline, deduplicated
 * against existing drafts, writes `<uuid>.json` files atomically (all generated
 * and verified before any disk write, using `flag: "wx"`), and formats readable
 * Arabic descriptions for every relation.
 */
export async function generateLogicSkeletons(
  options: GenerateLogicSkeletonsOptions,
): Promise<GenerateLogicSkeletonsResult> {
  const count = options.count ?? 1;
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("--count must be a positive integer.");
  }

  const random = options.random ?? Math.random;
  const createId = options.createId ?? randomUUID;
  const outputDirectory = options.outputDirectory ?? DEFAULT_LOGIC_DRAFT_DIRECTORY;
  const existingDraftsDirectory =
    options.existingDraftsDirectory ?? DEFAULT_LOGIC_DRAFT_DIRECTORY;

  const usedSolutions = await readExistingLogicSolutions([
    existingDraftsDirectory,
    outputDirectory,
  ]);
  const solutions = generateUnusedSolutions(options.size, count, usedSolutions, random);

  const items = solutions.map((solution) => {
    const relations = generateMinimalRelationSet(options.size, solution, random);
    return buildSkeletonDraft({
      id: createId(),
      size: options.size,
      solution,
      relations,
    });
  });

  await mkdir(outputDirectory, { recursive: true });
  const filePaths: string[] = [];
  for (const item of items) {
    const filePath = path.join(outputDirectory, `${item.id}.json`);
    await writeFile(filePath, `${JSON.stringify(item, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    filePaths.push(filePath);
  }

  const entries = items.map((item, index) => ({
    item,
    filePath: filePaths[index]!,
  }));
  const guides = entries.map((entry) =>
    formatSkeletonGuide(
      entry.item,
      path.relative(process.cwd(), entry.filePath) || entry.filePath,
    ),
  );

  let writtenGuidePath: string | undefined;
  if (options.guideFilePath) {
    await mkdir(path.dirname(options.guideFilePath), { recursive: true });
    await writeFile(
      options.guideFilePath,
      formatBatchSkeletonGuides(entries, process.cwd()),
      "utf8",
    );
    writtenGuidePath = options.guideFilePath;
  }

  return {
    filePaths,
    items,
    guides,
    guideFilePath: writtenGuidePath,
  };
}

export type SkeletonCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly size: LogicGridSize;
      readonly count: number;
      readonly output?: string;
      readonly seed?: number;
      readonly guide?: string;
    };

export function parseSkeletonCliArgs(args: readonly string[]): SkeletonCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      size: { type: "string" },
      count: { type: "string" },
      output: { type: "string" },
      seed: { type: "string" },
      guide: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const size = LOGIC_GRID_SIZES.find((candidate) => String(candidate) === values.size);
  if (!size) {
    throw new Error("--size is required and must be one of 3, 4.");
  }

  let count = 1;
  if (values.count !== undefined) {
    if (values.count.trim().length === 0) {
      throw new Error("--count must be a positive integer.");
    }
    const parsedCount = Number(values.count);
    if (!Number.isSafeInteger(parsedCount) || parsedCount < 1) {
      throw new Error("--count must be a positive integer.");
    }
    count = parsedCount;
  }

  let seed: number | undefined;
  if (values.seed !== undefined) {
    if (values.seed.trim().length === 0) {
      throw new Error("--seed must be a finite integer.");
    }
    const parsedSeed = Number(values.seed);
    if (!Number.isSafeInteger(parsedSeed)) {
      throw new Error("--seed must be a finite integer.");
    }
    seed = parsedSeed;
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  const guide = values.guide?.trim();
  if (guide !== undefined && guide.length === 0) {
    throw new Error("--guide must be a non-empty file path when provided.");
  }

  return {
    help: false,
    size,
    count,
    output: output === undefined ? undefined : path.resolve(output),
    seed,
    guide: guide === undefined ? undefined : path.resolve(guide),
  };
}
