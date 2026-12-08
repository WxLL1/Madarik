import { describe, expect, it } from "vitest";

import {
  buildOgCardModel,
  parseOgQuery,
  tokenizeRtlForSatori,
} from "@/lib/og/og-cards";

describe("parseOgQuery", () => {
  it("defaults to brand card when no query params are supplied", () => {
    expect(parseOgQuery(new URLSearchParams())).toEqual({
      kind: "brand",
      logicPuzzleId: null,
    });
  });

  it("normalizes canonical and hyphenated game keys", () => {
    expect(parseOgQuery(new URLSearchParams("game=daily"))).toEqual({
      kind: "daily",
      logicPuzzleId: null,
    });
    expect(parseOgQuery(new URLSearchParams("game=speed-blitz"))).toEqual({
      kind: "speed_blitz",
      logicPuzzleId: null,
    });
    expect(parseOgQuery(new URLSearchParams("game=logic_grid&id=15"))).toEqual({
      kind: "logic_grid",
      logicPuzzleId: 15,
    });
  });

  it("rejects unknown game keys or invalid/mismatched puzzle IDs", () => {
    expect(parseOgQuery(new URLSearchParams("game=unknown"))).toBeNull();
    expect(parseOgQuery(new URLSearchParams("game=logic_grid&id=0"))).toBeNull();
    expect(parseOgQuery(new URLSearchParams("game=logic_grid&id=abc"))).toBeNull();
    expect(parseOgQuery(new URLSearchParams("game=sudoku&id=4"))).toBeNull();
  });
});

describe("tokenizeRtlForSatori", () => {
  it("keeps Arabic words in reading order and separates trailing commas cleanly", () => {
    expect(tokenizeRtlForSatori("تحدٍّ ذهني قصير، جديد كل يوم")).toEqual([
      { leading: [], core: "تحدٍّ", trailing: [] },
      { leading: [], core: "ذهني", trailing: [] },
      { leading: [], core: "قصير", trailing: ["،"] },
      { leading: [], core: "جديد", trailing: [] },
      { leading: [], core: "كل", trailing: [] },
      { leading: [], core: "يوم", trailing: [] },
    ]);
  });

  it("mirrors parentheses around Arabic/mixed runs and preserves standalone markers", () => {
    expect(tokenizeRtlForSatori("دون تعارض (50 نقطة خبرة). · 6")).toEqual([
      { leading: [], core: "دون", trailing: [] },
      { leading: [], core: "تعارض", trailing: [] },
      { leading: [")"], core: "50", trailing: [] },
      { leading: [], core: "نقطة", trailing: [] },
      { leading: [], core: "خبرة", trailing: ["(", "."] },
      { leading: [], core: "·", trailing: [] },
      { leading: [], core: "6", trailing: [] },
    ]);
  });
});

describe("buildOgCardModel", () => {
  it("builds deterministic daily card with puzzle number and 6 stages", () => {
    const model = buildOgCardModel({
      query: { kind: "daily", logicPuzzleId: null },
      riyadhToday: "2026-12-08",
      launchDate: "2026-11-23",
    });

    expect(model.kind).toBe("daily");
    if (model.kind !== "daily") {
      throw new Error("Expected daily card model");
    }
    expect(model.puzzleNumber).toBe(16);
    expect(model.stages).toHaveLength(6);
    expect(new Set(model.stages.map((stage) => stage.game)).size).toBe(6);
  });

  it("builds specific logic puzzle card without exposing any solution", () => {
    const model = buildOgCardModel({
      query: { kind: "logic_grid", logicPuzzleId: 7 },
      riyadhToday: "2026-12-08",
      logicPuzzle: { id: 7, size: 4, title: "مسابقة الخط العربي" },
    });

    expect(model.kind).toBe("logic_grid");
    const serialized = JSON.stringify(model);
    expect(serialized).toContain("مسابقة الخط العربي");
    expect(serialized).toContain("4×4");
    expect(serialized).toContain("90");
    expect(serialized).not.toContain("solution");
  });
});
