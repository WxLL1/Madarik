import { describe, expect, it } from "vitest";

import type { LogicCatalogItem } from "@/lib/api/logic";
import {
  computeLogicCatalogProgress,
  filterLogicCatalog,
  groupLogicCatalogBySize,
  LOGIC_PICKER_PAGE_SIZE,
  normalizeLogicSearchText,
  paginateLogicCatalog,
} from "@/lib/logic/logic-catalog-filter";

const SAMPLE_CATALOG: readonly LogicCatalogItem[] = [
  { id: 1, size: 3, title: "رحلة إلى العُلا", solved: true },
  { id: 2, size: 3, title: "مكتبة الإسكندرية", solved: false },
  { id: 3, size: 3, title: "أطباق القهوة العربية", solved: false },
  { id: 4, size: 4, title: "مسابقة الفلك الكبرى", solved: true },
  { id: 5, size: 4, title: "ورشة الخزف الدمشقي", solved: false },
];

describe("normalizeLogicSearchText", () => {
  it("folds hamza, alef maqsura, ta marbuta, tashkeel, and extra spaces", () => {
    expect(normalizeLogicSearchText("  مَكتبةُ   الإسكندريّة  ")).toBe(
      normalizeLogicSearchText("مكتبه الاسكندريه"),
    );
    expect(normalizeLogicSearchText("العُلا")).toBe("العلا");
    expect(normalizeLogicSearchText("سُرى")).toBe("سري");
  });
});

describe("computeLogicCatalogProgress", () => {
  it("computes solved, total, and rounded percentage per size scope", () => {
    expect(computeLogicCatalogProgress(SAMPLE_CATALOG, null)).toEqual({
      solved: 2,
      total: 5,
      percent: 40,
    });
    expect(computeLogicCatalogProgress(SAMPLE_CATALOG, 3)).toEqual({
      solved: 1,
      total: 3,
      percent: 33,
    });
    expect(computeLogicCatalogProgress(SAMPLE_CATALOG, 4)).toEqual({
      solved: 1,
      total: 2,
      percent: 50,
    });
    expect(computeLogicCatalogProgress([], null)).toEqual({
      solved: 0,
      total: 0,
      percent: 0,
    });
  });
});

describe("filterLogicCatalog", () => {
  it("matches normalized Arabic titles while leaving rendered titles untouched", () => {
    const matches = filterLogicCatalog(SAMPLE_CATALOG, {
      size: null,
      solvedFilter: "all",
      signedIn: true,
      query: "الاسكندريه",
    });

    expect(matches).toEqual([
      { id: 2, size: 3, title: "مكتبة الإسكندرية", solved: false },
    ]);

    const culaMatches = filterLogicCatalog(SAMPLE_CATALOG, {
      size: 3,
      solvedFilter: "all",
      signedIn: false,
      query: "رحله الى العلا",
    });
    expect(culaMatches.map((item) => item.id)).toEqual([1]);
  });

  it("applies the unsolved filter only when signed in", () => {
    const signedInUnsolved = filterLogicCatalog(SAMPLE_CATALOG, {
      size: null,
      solvedFilter: "unsolved",
      signedIn: true,
      query: "",
    });
    expect(signedInUnsolved.map((item) => item.id)).toEqual([2, 3, 5]);

    const guestAttempt = filterLogicCatalog(SAMPLE_CATALOG, {
      size: null,
      solvedFilter: "unsolved",
      signedIn: false,
      query: "",
    });
    expect(guestAttempt.map((item) => item.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("combines size scoping, unsolved filtering, and search query", () => {
    const result = filterLogicCatalog(SAMPLE_CATALOG, {
      size: 4,
      solvedFilter: "unsolved",
      signedIn: true,
      query: "خزف",
    });
    expect(result.map((item) => item.id)).toEqual([5]);
  });
});

describe("paginateLogicCatalog", () => {
  it("slices up to visibleCount and reports remaining items", () => {
    const largeBank: LogicCatalogItem[] = Array.from({ length: 35 }, (_, idx) => ({
      id: idx + 1,
      size: idx < 20 ? 3 : 4,
      title: `لغز ${idx + 1}`,
      solved: false,
    }));

    const page1 = paginateLogicCatalog(largeBank, LOGIC_PICKER_PAGE_SIZE);
    expect(page1.items).toHaveLength(15);
    expect(page1.totalCount).toBe(35);
    expect(page1.remainingCount).toBe(20);
    expect(page1.hasMore).toBe(true);

    const page3 = paginateLogicCatalog(largeBank, LOGIC_PICKER_PAGE_SIZE * 3);
    expect(page3.items).toHaveLength(35);
    expect(page3.remainingCount).toBe(0);
    expect(page3.hasMore).toBe(false);

    const clamped = paginateLogicCatalog(largeBank, -5);
    expect(clamped.items).toEqual([]);
    expect(clamped.remainingCount).toBe(35);
  });
});

describe("groupLogicCatalogBySize", () => {
  it("groups items into 3x3 then 4x4 buckets and skips empty sizes", () => {
    expect(groupLogicCatalogBySize(SAMPLE_CATALOG)).toEqual([
      { size: 3, items: SAMPLE_CATALOG.slice(0, 3) },
      { size: 4, items: SAMPLE_CATALOG.slice(3, 5) },
    ]);

    expect(
      groupLogicCatalogBySize(SAMPLE_CATALOG.filter((item) => item.size === 4)),
    ).toEqual([{ size: 4, items: SAMPLE_CATALOG.slice(3, 5) }]);
  });
});
