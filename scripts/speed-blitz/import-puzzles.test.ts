import { describe, expect, it, vi } from "vitest";

import type { BlitzBankItem } from "../../lib/game/speed-blitz";
import { generateBlitzQuestions } from "./generation";
import { BLITZ_IMPORT_CHUNK_SIZE, importBlitzDrafts } from "./import-puzzles";

const ARITHMETIC_ITEM: BlitzBankItem = {
  id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de401",
  type: "arithmetic",
  tier: 1,
  payload: {
    kind: "arithmetic",
    prompt: "احسب: 7 + 5",
    options: ["12", "11", "13", "2"],
    a: 7,
    b: 5,
    op: "+",
  },
  answer: "12",
};

const SEQUENCE_ITEM: BlitzBankItem = {
  id: "0b8dfad6-2f52-4c31-9ac4-1d6f0d9de402",
  type: "sequence",
  tier: 1,
  payload: {
    kind: "sequence",
    prompt: "ما العدد الناقص في المتتالية؟ 2، 5، 8، ؟",
    options: ["11", "9", "10", "14"],
    rule: { kind: "arithmetic", start: 2, step: 3 },
    missingIndex: 3,
    termsCount: 4,
  },
  answer: "11",
};

function createDependencies() {
  return {
    findExistingByTypes: vi.fn().mockResolvedValue([]),
    insertDrafts: vi.fn().mockResolvedValue(undefined),
  };
}

describe("importBlitzDrafts", () => {
  it("inserts every new draft as a blitz_questions row with draft status", async () => {
    const dependencies = createDependencies();

    const result = await importBlitzDrafts([ARITHMETIC_ITEM], dependencies);

    expect(result).toEqual({ inserted: 1, skippedIds: [] });
    expect(dependencies.findExistingByTypes).toHaveBeenCalledWith(["arithmetic"]);
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toEqual([
      {
        type: "arithmetic",
        tier: 1,
        payload: ARITHMETIC_ITEM.payload,
        answer: "12",
        status: "draft",
      },
    ]);
  });

  it("skips drafts the bank already holds and inserts the rest", async () => {
    const dependencies = {
      findExistingByTypes: vi.fn().mockResolvedValue([
        {
          id: 7,
          type: ARITHMETIC_ITEM.type,
          tier: ARITHMETIC_ITEM.tier,
          payload: ARITHMETIC_ITEM.payload,
          answer: ARITHMETIC_ITEM.answer,
          status: "draft",
        },
      ]),
      insertDrafts: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importBlitzDrafts(
      [ARITHMETIC_ITEM, SEQUENCE_ITEM],
      dependencies,
    );

    expect(result.inserted).toBe(1);
    expect(result.skippedIds).toEqual([ARITHMETIC_ITEM.id]);
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toHaveLength(1);
    expect(dependencies.insertDrafts.mock.calls[0]?.[0][0]).toMatchObject({
      type: "sequence",
      status: "draft",
    });
  });

  it("refuses the whole import when identical content is already approved", async () => {
    const dependencies = {
      findExistingByTypes: vi.fn().mockResolvedValue([
        {
          id: 7,
          type: ARITHMETIC_ITEM.type,
          tier: ARITHMETIC_ITEM.tier,
          payload: ARITHMETIC_ITEM.payload,
          answer: ARITHMETIC_ITEM.answer,
          status: "approved",
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(
      importBlitzDrafts([ARITHMETIC_ITEM, SEQUENCE_ITEM], dependencies),
    ).rejects.toThrow("Refusing to import content already approved");
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("skips approved collisions and inserts only new drafts when skipApproved is true", async () => {
    const dependencies = {
      findExistingByTypes: vi.fn().mockResolvedValue([
        {
          id: 7,
          type: ARITHMETIC_ITEM.type,
          tier: ARITHMETIC_ITEM.tier,
          payload: ARITHMETIC_ITEM.payload,
          answer: ARITHMETIC_ITEM.answer,
          status: "approved",
        },
      ]),
      insertDrafts: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importBlitzDrafts(
      [ARITHMETIC_ITEM, SEQUENCE_ITEM],
      dependencies,
      { skipApproved: true },
    );

    expect(result).toEqual({ inserted: 1, skippedIds: [ARITHMETIC_ITEM.id] });
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toEqual([
      {
        type: "sequence",
        tier: 1,
        payload: SEQUENCE_ITEM.payload,
        answer: "11",
        status: "draft",
      },
    ]);
  });

  it("refuses invalid drafts before querying the database", async () => {
    const broken: BlitzBankItem = {
      ...ARITHMETIC_ITEM,
      payload: { ...ARITHMETIC_ITEM.payload, options: ["12", "12", "13", "2"] },
    };
    const dependencies = createDependencies();

    await expect(importBlitzDrafts([broken], dependencies)).rejects.toThrow(
      "Refusing to import invalid drafts",
    );
    expect(dependencies.findExistingByTypes).not.toHaveBeenCalled();
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses a tampered answer the recomputation disproves", async () => {
    const tampered: BlitzBankItem = { ...ARITHMETIC_ITEM, answer: "11" };
    const dependencies = createDependencies();

    await expect(importBlitzDrafts([tampered], dependencies)).rejects.toThrow(
      "independently recomputed answer",
    );
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses to import against a malformed existing row", async () => {
    const dependencies = {
      findExistingByTypes: vi.fn().mockResolvedValue([
        {
          id: 7,
          type: "arithmetic",
          tier: 9,
          payload: null,
          answer: "",
          status: "draft",
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(importBlitzDrafts([ARITHMETIC_ITEM], dependencies)).rejects.toThrow(
      "has invalid content",
    );
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("rejects an empty import", async () => {
    const dependencies = createDependencies();

    await expect(importBlitzDrafts([], dependencies)).rejects.toThrow(
      "No speed blitz drafts",
    );
    expect(dependencies.findExistingByTypes).not.toHaveBeenCalled();
  });

  it("inserts large imports in chunks of BLITZ_IMPORT_CHUNK_SIZE rows", async () => {
    let seed = 9001;
    const items = generateBlitzQuestions(
      {
        perTier: 200,
        tiers: [1, 2, 3],
        types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
      },
      () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
    );
    const dependencies = createDependencies();

    const result = await importBlitzDrafts(items, dependencies);

    expect(result.inserted).toBe(600);
    expect(dependencies.insertDrafts).toHaveBeenCalledTimes(3);
    expect(dependencies.insertDrafts.mock.calls.map((call) => call[0].length)).toEqual([
      BLITZ_IMPORT_CHUNK_SIZE,
      BLITZ_IMPORT_CHUNK_SIZE,
      600 - BLITZ_IMPORT_CHUNK_SIZE * 2,
    ]);
  });
});
