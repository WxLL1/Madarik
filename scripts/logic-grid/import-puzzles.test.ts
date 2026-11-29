import { describe, expect, it, vi } from "vitest";

import type { LogicBankItem } from "../../lib/game/logic-grid";
import { importLogicDrafts } from "./import-puzzles";

const MIXED_SOLUTION = [
  [0, 1, 2],
  [0, 1, 2],
];

function createSize4Item(id: string): LogicBankItem {
  return {
    id,
    size: 4,
    payload: {
      title: "لغز رباعي",
      categories: [
        { label: "الأشخاص", items: ["أحمد", "خالد", "عمر", "سعد"] },
        { label: "المدن", items: ["جدة", "الرياض", "الدمام", "مكة"] },
        { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة", "المشي"] },
        { label: "الحيوانات", items: ["قطة", "كلب", "أرنب", "عصفور"] },
      ],
      clues: [1, 2, 3].flatMap((category) =>
        [0, 1, 2].map((item) => ({
          text: `ربط مباشر ${category}-${item}.`,
          relation: { kind: "is", category, item, primary: item + 1 },
        })),
      ),
    },
    solution: [
      [1, 2, 3, 0],
      [1, 2, 3, 0],
      [1, 2, 3, 0],
    ],
  };
}

function createItem(id: string): LogicBankItem {
  return {
    id,
    size: 3,
    payload: {
      title: "لغز الأشخاص والمدن",
      categories: [
        { label: "الأشخاص", items: ["سارة", "ليلى", "نورة"] },
        { label: "المدن", items: ["جدة", "الرياض", "الدمام"] },
        { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة"] },
      ],
      clues: [
        {
          text: "سارة تسكن في جدة.",
          relation: { kind: "is", category: 1, item: 0, primary: 0 },
        },
        {
          text: "ليلى ليست في الدمام.",
          relation: { kind: "isNot", category: 1, item: 1, primary: 2 },
        },
        {
          text: "هواية سارة هي القراءة.",
          relation: { kind: "is", category: 2, item: 0, primary: 0 },
        },
        {
          text: "صاحبة الرياض هي صاحبة الرسم.",
          relation: {
            kind: "together",
            categoryA: 1,
            itemA: 1,
            categoryB: 2,
            itemB: 1,
          },
        },
        {
          text: "صاحبة الدمام ليست صاحبة الرسم.",
          relation: { kind: "apart", categoryA: 1, itemA: 2, categoryB: 2, itemB: 1 },
        },
      ],
    },
    solution: MIXED_SOLUTION,
  };
}

const UUID_PATTERN = (index: number) =>
  `0b8dfad6-2f52-4c31-9ac4-1d6f0d9de4${String(index).padStart(2, "0")}`;

function createDependencies() {
  return {
    findExistingBySizes: vi.fn().mockResolvedValue([]),
    insertDrafts: vi.fn().mockResolvedValue(undefined),
  };
}

describe("importLogicDrafts", () => {
  it("inserts every new draft with the pinned per-size xp_reward", async () => {
    const size3 = createItem(UUID_PATTERN(1));
    const dependencies = createDependencies();

    const result = await importLogicDrafts([size3], dependencies);

    expect(result).toEqual({ inserted: 1, skippedIds: [] });
    expect(dependencies.findExistingBySizes).toHaveBeenCalledWith([3]);
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toEqual([
      {
        size: 3,
        payload: size3.payload,
        solution: MIXED_SOLUTION,
        xp_reward: 50,
        status: "draft",
      },
    ]);
  });

  it("pins xp_reward 90 for a 4×4 draft", async () => {
    const size4 = createSize4Item(UUID_PATTERN(2));
    const dependencies = createDependencies();

    await importLogicDrafts([size4], dependencies);

    expect(dependencies.insertDrafts.mock.calls[0]?.[0][0]).toMatchObject({
      size: 4,
      xp_reward: 90,
      status: "draft",
    });
  });

  it("skips drafts the bank already holds and inserts the rest", async () => {
    const banked = createItem(UUID_PATTERN(1));
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([
        {
          id: 7,
          size: 3,
          payload: banked.payload,
          solution: banked.solution,
          xp_reward: 50,
          status: "draft",
        },
      ]),
      insertDrafts: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importLogicDrafts(
      [banked, createSize4Item(UUID_PATTERN(3))],
      dependencies,
    );

    expect(result.inserted).toBe(1);
    expect(result.skippedIds).toEqual([banked.id]);
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0][0]).toMatchObject({
      size: 4,
      xp_reward: 90,
      status: "draft",
    });
  });

  it("refuses the whole import when identical content is already approved", async () => {
    const approved = createItem(UUID_PATTERN(1));
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([
        {
          id: 7,
          size: 3,
          payload: approved.payload,
          solution: approved.solution,
          xp_reward: 50,
          status: "approved",
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(
      importLogicDrafts([approved, createSize4Item(UUID_PATTERN(3))], dependencies),
    ).rejects.toThrow("Refusing to import content already approved");
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses invalid drafts before querying the database", async () => {
    const broken = createItem(UUID_PATTERN(1));
    broken.payload.clues[0]!.relation = {
      kind: "is",
      category: 1,
      item: 0,
      primary: 1,
    };
    const dependencies = createDependencies();

    await expect(importLogicDrafts([broken], dependencies)).rejects.toThrow(
      "Refusing to import invalid drafts",
    );
    expect(dependencies.findExistingBySizes).not.toHaveBeenCalled();
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses to import against a malformed existing row", async () => {
    const dependencies = {
      findExistingBySizes: vi
        .fn()
        .mockResolvedValue([
          {
            id: 7,
            size: 3,
            payload: null,
            solution: "garbage",
            xp_reward: 50,
            status: "draft",
          },
        ]),
      insertDrafts: vi.fn(),
    };

    await expect(
      importLogicDrafts([createItem(UUID_PATTERN(1))], dependencies),
    ).rejects.toThrow("has invalid content");
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("rejects an empty import", async () => {
    const dependencies = createDependencies();

    await expect(importLogicDrafts([], dependencies)).rejects.toThrow(
      "No logic grid drafts",
    );
    expect(dependencies.findExistingBySizes).not.toHaveBeenCalled();
  });
});
