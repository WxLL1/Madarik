import { describe, expect, it, vi } from "vitest";

import type { LogicContent } from "../../lib/game/logic-grid";
import {
  LOGIC_APPROVE_CHUNK_SIZE,
  approveLogicReviewBatch,
  assertUniqueApprovedLogicTitle,
  formatLogicBatchSummary,
  formatLogicForReview,
  parseReviewCliArgs,
  parseReviewableLogic,
  summarizeLogicReviewBatch,
  verifyReviewableLogicBatch,
  verifyReviewableLogicItem,
} from "./review-puzzles";

const CONTENT: LogicContent = {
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
        relation: { kind: "together", categoryA: 1, itemA: 1, categoryB: 2, itemB: 1 },
      },
      {
        text: "صاحبة الدمام ليست صاحبة الرسم.",
        relation: { kind: "apart", categoryA: 1, itemA: 2, categoryB: 2, itemB: 1 },
      },
    ],
  },
  solution: [
    [0, 1, 2],
    [0, 1, 2],
  ],
};

describe("parseReviewableLogic", () => {
  it("accepts a draft row whose content passes the shared contract", () => {
    const reviewable = parseReviewableLogic({
      id: 7,
      size: 3,
      payload: CONTENT.payload,
      solution: CONTENT.solution,
      xp_reward: 50,
      status: "draft",
    });

    expect(reviewable.id).toBe(7);
    expect(reviewable.content).toEqual(CONTENT);
  });

  it("rejects approved rows, malformed rows, and invalid content", () => {
    expect(() =>
      parseReviewableLogic({
        id: 7,
        size: 3,
        payload: CONTENT.payload,
        solution: CONTENT.solution,
        xp_reward: 50,
        status: "approved",
      }),
    ).toThrow("not a draft");

    expect(() =>
      parseReviewableLogic({
        id: "7",
        size: 3,
        payload: {},
        solution: null,
        status: "draft",
      }),
    ).toThrow("Invalid logic review row");

    expect(() =>
      parseReviewableLogic({
        id: 7,
        size: 3,
        payload: { ...CONTENT.payload, clues: [] },
        solution: CONTENT.solution,
        xp_reward: 50,
        status: "draft",
      }),
    ).toThrow("invalid content");
  });
});

describe("formatLogicForReview", () => {
  it("renders categories, every clue with its relation kind, and the solution", () => {
    const lines = formatLogicForReview(CONTENT);

    expect(lines[0]).toBe("3×3 — لغز الأشخاص والمدن — 5 clue(s)");
    expect(lines[1]).toBe("الأشخاص: سارة، ليلى، نورة");
    expect(lines[2]).toBe("المدن: جدة، الرياض، الدمام");
    expect(lines[3]).toBe("الهوايات: القراءة، الرسم، السباحة");
    expect(lines[4]).toBe("البنود:");
    expect(lines[5]).toBe("1. سارة تسكن في جدة. [is]");
    expect(lines[6]).toBe("2. ليلى ليست في الدمام. [isNot]");
    expect(lines[9]).toBe("5. صاحبة الدمام ليست صاحبة الرسم. [apart]");
    expect(lines[10]).toBe("الحل:");
    expect(lines[11]).toBe("سارة: جدة، القراءة");
    expect(lines[12]).toBe("ليلى: الرياض، الرسم");
    expect(lines[13]).toBe("نورة: الدمام، السباحة");
    expect(lines).toHaveLength(14);
  });

  it("inverts non-identity solution permutations into primary-row assignments", () => {
    const nonIdentity: LogicContent = {
      size: 3,
      payload: {
        title: "رحلات العطلة",
        categories: [
          { label: "المسافرون", items: ["خالد", "طارق", "ماجد"] },
          { label: "المدينة", items: ["أبها", "العُلا", "جدة"] },
          { label: "الوسيلة", items: ["القطار", "السيارة", "الطائرة"] },
        ],
        clues: [
          {
            text: "سافر ماجد بالسيارة.",
            relation: { kind: "is", category: 2, item: 1, primary: 2 },
          },
          {
            text: "استقلّ المسافر إلى جدة القطار.",
            relation: {
              kind: "together",
              categoryA: 1,
              itemA: 2,
              categoryB: 2,
              itemB: 0,
            },
          },
          {
            text: "لم يسافر طارق إلى العُلا.",
            relation: { kind: "isNot", category: 1, item: 1, primary: 1 },
          },
          {
            text: "ذهب المتّجه إلى أبها بالسيارة.",
            relation: {
              kind: "together",
              categoryA: 1,
              itemA: 0,
              categoryB: 2,
              itemB: 1,
            },
          },
        ],
      },
      solution: [
        [2, 0, 1],
        [1, 2, 0],
      ],
    };

    const lines = formatLogicForReview(nonIdentity);
    expect(lines.slice(-3)).toEqual([
      "خالد: العُلا، الطائرة",
      "طارق: جدة، القطار",
      "ماجد: أبها، السيارة",
    ]);
  });
});

describe("parseReviewCliArgs", () => {
  const fullConfirmation = [
    "--approve",
    "7",
    "--confirm-msa",
    "--confirm-solvable",
    "--confirm-fit",
  ];

  it("defaults to list mode and supports help", () => {
    expect(parseReviewCliArgs([])).toEqual({ help: false, mode: "list" });
    expect(parseReviewCliArgs(["--list"])).toEqual({ help: false, mode: "list" });
    expect(parseReviewCliArgs(["--help"])).toEqual({ help: true });
  });

  it("parses an approval and batch approval only with every checklist flag", () => {
    expect(parseReviewCliArgs(fullConfirmation)).toEqual({
      help: false,
      mode: "approve",
      id: 7,
    });
    expect(
      parseReviewCliArgs([
        "--approve-batch",
        "--confirm-msa",
        "--confirm-solvable",
        "--confirm-fit",
      ]),
    ).toEqual({
      help: false,
      mode: "approve-batch",
    });
    expect(parseReviewCliArgs(["--summary"])).toEqual({
      help: false,
      mode: "summary",
    });
  });

  it("rejects partial confirmations, stray flags, conflicting modes, and bad ids", () => {
    expect(() => parseReviewCliArgs(["--approve", "7", "--confirm-msa"])).toThrow(
      "Missing review confirmation(s)",
    );
    expect(() =>
      parseReviewCliArgs(["--approve-batch", "--confirm-msa", "--confirm-fit"]),
    ).toThrow("Missing review confirmation(s)");
    expect(() => parseReviewCliArgs(["--confirm-msa"])).toThrow(
      "Confirmation flags require --approve <id>",
    );
    expect(() => parseReviewCliArgs(["--summary", "--confirm-msa"])).toThrow(
      "Confirmation flags require --approve <id> or --approve-batch",
    );
    expect(() => parseReviewCliArgs(["--list", ...fullConfirmation])).toThrow(
      "--list cannot be combined with --approve",
    );
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        "7",
        "--approve-batch",
        "--confirm-msa",
        "--confirm-solvable",
        "--confirm-fit",
      ]),
    ).toThrow("Choose only one mode");
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        "abc",
        "--confirm-msa",
        "--confirm-solvable",
        "--confirm-fit",
      ]),
    ).toThrow("numeric logic_puzzles id");
  });
});

describe("batch verification, summary, and chunked approval", () => {
  function draftRow(id: number, content: LogicContent): Record<string, unknown> {
    return {
      id,
      size: content.size,
      payload: content.payload,
      solution: content.solution,
      xp_reward: content.size === 3 ? 50 : 90,
      status: "draft",
    };
  }

  function createDistinctSize4Content(title: string, offset: number): LogicContent {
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
    const p0 = permutations[offset % permutations.length]!;
    const p1 = permutations[Math.floor(offset / permutations.length)]!;
    const p2 = permutations[(offset + 5) % permutations.length]!;
    const solution = [p0, p1, p2];
    const categories = [
      { label: "الأشخاص", items: ["أحمد", "خالد", "عمر", "سعد"] },
      { label: "المدن", items: ["جدة", "الرياض", "الدمام", "مكة"] },
      { label: "الهوايات", items: ["القراءة", "الرسم", "السباحة", "المشي"] },
      { label: "الحيوانات", items: ["قطة", "كلب", "أرنب", "عصفور"] },
    ];
    return {
      size: 4,
      payload: {
        title,
        categories,
        clues: [1, 2, 3].flatMap((category) =>
          [0, 1, 2].map((item) => {
            const primary = solution[category - 1]![item]!;
            return {
              text: `${categories[0]!.items[primary]!} يرتبط بـ ${categories[category]!.items[item]!}.`,
              relation: { kind: "is" as const, category, item, primary },
            };
          }),
        ),
      },
      solution,
    };
  }

  it("rejects non-unique clues, mismatched clue texts, and Arabic hygiene failures", () => {
    const nonUnique: LogicContent = {
      ...CONTENT,
      payload: {
        ...CONTENT.payload,
        clues: CONTENT.payload.clues.slice(0, 3),
      },
    };
    expect(() => verifyReviewableLogicItem(draftRow(1, nonUnique))).toThrow(
      "unique solution",
    );

    const mismatchedText: LogicContent = {
      ...CONTENT,
      payload: {
        ...CONTENT.payload,
        clues: CONTENT.payload.clues.map((clue, index) =>
          index === 0 ? { ...clue, text: "نورة تسكن في جدة." } : clue,
        ),
      },
    };
    expect(() => verifyReviewableLogicItem(draftRow(2, mismatchedText))).toThrow(
      "failed content checks",
    );
  });

  it("rejects duplicate normalized titles across a review batch before any approval", async () => {
    const second: LogicContent = {
      ...createDistinctSize4Content("  لُغزُ   الاشخاص والمدن ", 0),
    };
    const approveChunk = vi.fn();

    await expect(
      approveLogicReviewBatch({
        fetchDraftRows: async () => [draftRow(1, CONTENT), draftRow(2, second)],
        approveChunk,
      }),
    ).rejects.toThrow("Duplicate normalized title");
    expect(approveChunk).not.toHaveBeenCalled();
  });

  it("rejects drafts whose normalized title collides with already-approved DB puzzles", async () => {
    const draftWithCollision = createDistinctSize4Content("  لُغزُ الاشخاص والمدن ", 0);
    const approveChunk = vi.fn();

    await expect(
      approveLogicReviewBatch({
        fetchDraftRows: async () => [draftRow(10, draftWithCollision)],
        fetchApprovedTitles: async () => [{ id: 3, title: "لغز الأشخاص والمدن" }],
        approveChunk,
      }),
    ).rejects.toThrow("Duplicate normalized title");
    expect(approveChunk).not.toHaveBeenCalled();

    const parsed = verifyReviewableLogicItem(draftRow(10, draftWithCollision));
    expect(() =>
      assertUniqueApprovedLogicTitle(parsed, [{ id: 3, title: "لغز الأشخاص والمدن" }]),
    ).toThrow("already approved in logic_puzzles (id 3)");
  });

  it("summarizes size breakdown along with every puzzle's clues and solution", () => {
    const second = createDistinctSize4Content("مجموعة الفلك", 1);
    const verified = verifyReviewableLogicBatch([
      draftRow(1, CONTENT),
      draftRow(2, second),
    ]);

    const summary = summarizeLogicReviewBatch(verified);
    expect(summary).toEqual({
      total: 2,
      bySize: { 3: 1, 4: 1 },
      titles: ["لغز الأشخاص والمدن", "مجموعة الفلك"],
    });

    const lines = formatLogicBatchSummary(verified).join("\n");
    expect(lines).toContain("Draft logic batch summary: 2 puzzle(s) (3×3: 1, 4×4: 1).");
    expect(lines).toContain("Logic puzzle 1");
    expect(lines).toContain("Logic puzzle 2");
    expect(lines).toContain("البنود:");
    expect(lines).toContain("الحل:");
  });

  it("approves verified drafts in chunks of LOGIC_APPROVE_CHUNK_SIZE", async () => {
    const rows = Array.from({ length: 65 }, (_, index) =>
      draftRow(index + 1, createDistinctSize4Content(`لغز دفعة ${index + 1}`, index)),
    );
    const approveChunk = vi.fn(async (ids: readonly number[]) => ids.length);

    const result = await approveLogicReviewBatch({
      fetchDraftRows: async () => rows,
      approveChunk,
    });

    expect(result.approved).toBe(65);
    expect(approveChunk).toHaveBeenCalledTimes(2);
    expect(approveChunk.mock.calls.map((call) => call[0].length)).toEqual([
      LOGIC_APPROVE_CHUNK_SIZE,
      65 - LOGIC_APPROVE_CHUNK_SIZE,
    ]);
  });

  it("returns zero approved when no drafts are waiting and fails on chunk mismatch", async () => {
    const approveChunk = vi.fn();
    const emptyResult = await approveLogicReviewBatch({
      fetchDraftRows: async () => [],
      approveChunk,
    });
    expect(emptyResult.approved).toBe(0);
    expect(approveChunk).not.toHaveBeenCalled();

    await expect(
      approveLogicReviewBatch({
        fetchDraftRows: async () => [draftRow(1, CONTENT)],
        approveChunk: async () => 0,
      }),
    ).rejects.toThrow("Batch approval mismatch");
  });
});
