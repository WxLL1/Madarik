import { describe, expect, it, vi } from "vitest";

import type { LogicBankItem } from "../../lib/game/logic-grid";
import { LOGIC_IMPORT_CHUNK_SIZE, importLogicDrafts } from "./import-puzzles";

const MIXED_SOLUTION = [
  [0, 1, 2],
  [0, 1, 2],
];

function createSize4Item(id: string, titleSuffix = ""): LogicBankItem {
  const categories = [
    { label: "الأشخاص", items: ["أحمد", "خالد", "عمر", "سعد"] },
    { label: "المدن", items: ["جدة", "الرياض", "الدمام", "مكة"] },
    { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة", "المشي"] },
    { label: "الحيوانات", items: ["قطة", "كلب", "أرنب", "عصفور"] },
  ];
  return {
    id,
    size: 4,
    payload: {
      title: titleSuffix ? `لغز رباعي ${titleSuffix}` : "لغز رباعي",
      categories,
      clues: [1, 2, 3].flatMap((category) =>
        [0, 1, 2].map((item) => ({
          text: `${categories[0]!.items[item + 1]!} يرتبط بـ ${categories[category]!.items[item]!}.`,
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
          relation: { kind: "isNot", category: 1, item: 2, primary: 1 },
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
      findExistingBySizes: vi.fn().mockResolvedValue([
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

  it("skips approved collisions and inserts only new drafts when skipApproved is true", async () => {
    const approved = createItem(UUID_PATTERN(1));
    const fresh = createSize4Item(UUID_PATTERN(2));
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
      insertDrafts: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importLogicDrafts([approved, fresh], dependencies, {
      skipApproved: true,
    });

    expect(result).toEqual({ inserted: 1, skippedIds: [approved.id] });
    expect(dependencies.insertDrafts).toHaveBeenCalledOnce();
    expect(dependencies.insertDrafts.mock.calls[0]?.[0]).toHaveLength(1);
    expect(dependencies.insertDrafts.mock.calls[0]?.[0][0]).toMatchObject({
      size: 4,
      xp_reward: 90,
      status: "draft",
    });
  });

  it("refuses duplicate normalized titles before querying the database", async () => {
    const first = createItem(UUID_PATTERN(1));
    const duplicateTitle = createSize4Item(UUID_PATTERN(2));
    duplicateTitle.payload.title = "  لغز الاشخاص والمدن ";
    const dependencies = createDependencies();

    await expect(
      importLogicDrafts([first, duplicateTitle], dependencies),
    ).rejects.toThrow("Duplicate normalized title");
    expect(dependencies.findExistingBySizes).not.toHaveBeenCalled();
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("refuses a new draft whose normalized title collides with an existing DB row across sizes", async () => {
    const freshSize4 = createSize4Item(UUID_PATTERN(1));
    freshSize4.payload.title = "  لُغزُ الاشخاص والمدن ";
    const dependencies = {
      findExistingBySizes: vi.fn().mockResolvedValue([]),
      findExistingTitles: vi.fn().mockResolvedValue([
        {
          id: 7,
          title: "لغز الأشخاص والمدن",
          status: "approved" as const,
        },
      ]),
      insertDrafts: vi.fn(),
    };

    await expect(importLogicDrafts([freshSize4], dependencies)).rejects.toThrow(
      "collides with existing bank row 7 (approved)",
    );
    expect(dependencies.insertDrafts).not.toHaveBeenCalled();
  });

  it("inserts large imports in chunks of LOGIC_IMPORT_CHUNK_SIZE rows", async () => {
    const arabicOrdinals = [
      "الأول",
      "الثاني",
      "الثالث",
      "الرابع",
      "الخامس",
      "السادس",
      "السابع",
      "الثامن",
      "التاسع",
      "العاشر",
      "الحادي عشر",
      "الثاني عشر",
      "الثالث عشر",
      "الرابع عشر",
      "الخامس عشر",
      "السادس عشر",
      "السابع عشر",
      "الثامن عشر",
      "التاسع عشر",
      "العشرون",
      "الحادي والعشرون",
      "الثاني والعشرون",
      "الثالث والعشرون",
      "الرابع والعشرون",
      "الخامس والعشرون",
      "السادس والعشرون",
      "السابع والعشرون",
      "الثامن والعشرون",
      "التاسع والعشرون",
      "الثلاثون",
    ];
    const items = arabicOrdinals.map((label, index) => {
      const base = createSize4Item(UUID_PATTERN(index + 1), label);
      return {
        ...base,
        solution: [
          [1, 2, 3, 0],
          [1, 2, 3, 0],
          [1, 2, 3, 0],
        ],
      };
    });
    // Vary solutions and clue primaries via valid permutations so cross-file checks pass.
    const permutations: [number, number, number, number][] = [
      [1, 2, 3, 0],
      [1, 2, 0, 3],
      [1, 3, 2, 0],
      [1, 3, 0, 2],
      [1, 0, 2, 3],
      [1, 0, 3, 2],
      [2, 1, 3, 0],
      [2, 1, 0, 3],
      [2, 3, 1, 0],
      [2, 3, 0, 1],
      [2, 0, 1, 3],
      [2, 0, 3, 1],
      [3, 1, 2, 0],
      [3, 1, 0, 2],
      [3, 2, 1, 0],
      [3, 2, 0, 1],
      [3, 0, 1, 2],
      [3, 0, 2, 1],
      [0, 1, 2, 3],
      [0, 1, 3, 2],
      [0, 2, 1, 3],
      [0, 2, 3, 1],
      [0, 3, 1, 2],
      [0, 3, 2, 1],
    ];
    const uniqueItems = items.map((item, index) => {
      const p0 = permutations[index % permutations.length]!;
      const p1 = permutations[Math.floor(index / permutations.length)]!;
      const p2 = permutations[(index + 7) % permutations.length]!;
      const solution = [p0, p1, p2];
      return {
        ...item,
        payload: {
          ...item.payload,
          clues: [1, 2, 3].flatMap((category) =>
            [0, 1, 2].map((itemIdx) => {
              const primary = solution[category - 1]![itemIdx]!;
              return {
                text: `${item.payload.categories[0]!.items[primary]!} يرتبط بـ ${item.payload.categories[category]!.items[itemIdx]!}.`,
                relation: { kind: "is" as const, category, item: itemIdx, primary },
              };
            }),
          ),
        },
        solution,
      };
    });

    const dependencies = createDependencies();
    const result = await importLogicDrafts(uniqueItems, dependencies);

    expect(result.inserted).toBe(30);
    expect(dependencies.insertDrafts).toHaveBeenCalledTimes(2);
    expect(dependencies.insertDrafts.mock.calls.map((call) => call[0].length)).toEqual([
      LOGIC_IMPORT_CHUNK_SIZE,
      30 - LOGIC_IMPORT_CHUNK_SIZE,
    ]);
  });
});
