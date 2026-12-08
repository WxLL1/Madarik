import type { LogicCatalogItem } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import { normalizeArabic } from "@/lib/game/normalize";

export const LOGIC_PICKER_PAGE_SIZE = 15;

export type LogicSolvedFilter = "all" | "unsolved";

export interface LogicCatalogFilterOptions {
  readonly size: LogicGridSize | null;
  readonly solvedFilter: LogicSolvedFilter;
  readonly signedIn: boolean;
  readonly query: string;
}

export interface LogicCatalogProgress {
  readonly solved: number;
  readonly total: number;
  readonly percent: number;
}

export interface PaginatedLogicCatalog {
  readonly items: LogicCatalogItem[];
  readonly totalCount: number;
  readonly remainingCount: number;
  readonly hasMore: boolean;
}

export interface LogicCatalogSizeGroup {
  readonly size: LogicGridSize;
  readonly items: LogicCatalogItem[];
}

const LOGIC_SIZE_ORDER: readonly LogicGridSize[] = [3, 4];

function scopeBySize(
  catalog: readonly LogicCatalogItem[],
  size: LogicGridSize | null,
): readonly LogicCatalogItem[] {
  return size === null ? catalog : catalog.filter((item) => item.size === size);
}

/**
 * Normalizes an Arabic puzzle title or search query using PRD §6 Arabic
 * normalization and collapsed whitespace so diacritics, hamza forms, alef
 * maqsura, and ta marbuta match seamlessly without changing rendered copy.
 */
export function normalizeLogicSearchText(value: string): string {
  return normalizeArabic(value).replace(/\s+/g, " ");
}

/**
 * Summarizes solved/total counts for the active size scope before text search
 * or unsolved-only filters are applied.
 */
export function computeLogicCatalogProgress(
  catalog: readonly LogicCatalogItem[],
  size: LogicGridSize | null,
): LogicCatalogProgress {
  const scoped = scopeBySize(catalog, size);
  const total = scoped.length;
  if (total === 0) {
    return { solved: 0, total: 0, percent: 0 };
  }

  let solved = 0;
  for (const item of scoped) {
    if (item.solved) {
      solved += 1;
    }
  }

  return {
    solved,
    total,
    percent: Math.round((solved / total) * 100),
  };
}

/**
 * Filters approved catalog entries by size, signed-in unsolved state, and
 * Arabic-normalized title query.
 */
export function filterLogicCatalog(
  catalog: readonly LogicCatalogItem[],
  options: LogicCatalogFilterOptions,
): LogicCatalogItem[] {
  const scoped = scopeBySize(catalog, options.size);
  const onlyUnsolved = options.signedIn && options.solvedFilter === "unsolved";
  const normalizedQuery = normalizeLogicSearchText(options.query);

  return scoped.filter((item) => {
    if (onlyUnsolved && item.solved) {
      return false;
    }
    if (normalizedQuery.length > 0) {
      return normalizeLogicSearchText(item.title).includes(normalizedQuery);
    }
    return true;
  });
}

/**
 * Slices a filtered catalog list for incremental "Load more" pagination.
 */
export function paginateLogicCatalog(
  items: readonly LogicCatalogItem[],
  visibleCount: number,
): PaginatedLogicCatalog {
  const safeCount = Number.isFinite(visibleCount)
    ? Math.max(0, Math.floor(visibleCount))
    : 0;
  const sliced = items.slice(0, safeCount);
  const totalCount = items.length;
  const remainingCount = Math.max(0, totalCount - sliced.length);

  return {
    items: sliced,
    totalCount,
    remainingCount,
    hasMore: remainingCount > 0,
  };
}

/**
 * Groups visible catalog items by grid size (3×3 before 4×4), omitting empty
 * buckets.
 */
export function groupLogicCatalogBySize(
  items: readonly LogicCatalogItem[],
): LogicCatalogSizeGroup[] {
  return LOGIC_SIZE_ORDER.flatMap((size) => {
    const groupItems = items.filter((item) => item.size === size);
    return groupItems.length > 0 ? [{ size, items: groupItems }] : [];
  });
}
