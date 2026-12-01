import { describe, expect, it, vi } from "vitest";

import type { BlitzQuestionContent } from "../../lib/game/speed-blitz";
import {
  BLITZ_APPROVE_CHUNK_SIZE,
  DEFAULT_BLITZ_SAMPLE_SIZE,
  approveBlitzReviewBatch,
  formatBlitzBatchSummary,
  formatBlitzBatchSummaryLines,
  formatBlitzForReview,
  formatMachineMetadata,
  parseReviewCliArgs,
  parseReviewableBlitz,
  selectBlitzReviewSample,
  summarizeBlitzReviewBatch,
  verifyReviewableBlitzBatch,
  verifyReviewableBlitzItem,
} from "./review-puzzles";

const ARITHMETIC: BlitzQuestionContent = {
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

const ODD_ONE_OUT: BlitzQuestionContent = {
  type: "odd_one_out",
  tier: 1,
  payload: {
    kind: "odd_one_out",
    prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
    options: ["أسد", "تفاح", "قط", "أرنب"],
    categories: ["الحيوانات", "الفواكه", "الحيوانات", "الحيوانات"],
  },
  answer: "تفاح",
};

describe("parseReviewableBlitz", () => {
  it("accepts a draft row whose content passes the shared contract", () => {
    const reviewable = parseReviewableBlitz({
      id: 7,
      type: ARITHMETIC.type,
      tier: ARITHMETIC.tier,
      payload: ARITHMETIC.payload,
      answer: ARITHMETIC.answer,
      status: "draft",
    });

    expect(reviewable.id).toBe(7);
    expect(reviewable.content).toEqual(ARITHMETIC);
  });

  it("rejects approved rows, malformed rows, and invalid content", () => {
    expect(() =>
      parseReviewableBlitz({
        id: 7,
        type: ARITHMETIC.type,
        tier: ARITHMETIC.tier,
        payload: ARITHMETIC.payload,
        answer: ARITHMETIC.answer,
        status: "approved",
      }),
    ).toThrow("not a draft");

    expect(() =>
      parseReviewableBlitz({
        id: "7",
        type: "arithmetic",
        tier: 1,
        payload: {},
        answer: "12",
      }),
    ).toThrow("Invalid blitz review row");

    expect(() =>
      parseReviewableBlitz({
        id: 7,
        type: "arithmetic",
        tier: 1,
        payload: { ...ARITHMETIC.payload, options: ["12", "12", "13", "2"] },
        answer: "12",
        status: "draft",
      }),
    ).toThrow("invalid content");
  });
});

describe("formatBlitzForReview and formatMachineMetadata", () => {
  it("renders the type, tier, prompt, options, metadata, and recomputed answer", () => {
    const lines = formatBlitzForReview(ARITHMETIC);

    expect(lines[0]).toBe("arithmetic — الدرجة 1 — احسب: 7 + 5");
    expect(lines[1]).toBe("1. 12");
    expect(lines[4]).toBe("4. 2");
    expect(lines[5]).toBe("العملية: 7 + 5");
    expect(lines[6]).toBe("الإجابة (المعاد حسابها): 12");
    expect(lines).toHaveLength(7);
  });

  it("renders the machine categories for odd-one-out", () => {
    const lines = formatBlitzForReview(ODD_ONE_OUT);

    expect(lines[5]).toBe("الفئات: الحيوانات، الفواكه، الحيوانات، الحيوانات");
    expect(lines[6]).toBe("الإجابة (المعاد حسابها): تفاح");
  });

  it("summarizes sequence rules and pattern cycles", () => {
    expect(
      formatMachineMetadata({
        type: "sequence",
        tier: 2,
        payload: {
          kind: "sequence",
          prompt: "س",
          options: ["1", "2", "3", "4"],
          rule: { kind: "arithmetic", start: 18, step: 7 },
          missingIndex: 0,
          termsCount: 4,
        },
        answer: "18",
      }),
    ).toBe("القاعدة: متتالية حسابية، البداية 18، الخطوة 7");

    expect(
      formatMachineMetadata({
        type: "sequence",
        tier: 3,
        payload: {
          kind: "sequence",
          prompt: "س",
          options: ["1", "2", "3", "4"],
          rule: { kind: "geometric", start: 2, ratio: 3 },
          missingIndex: 0,
          termsCount: 4,
        },
        answer: "2",
      }),
    ).toBe("القاعدة: متتالية هندسية، البداية 2، النسبة 3");

    expect(
      formatMachineMetadata({
        type: "pattern",
        tier: 1,
        payload: {
          kind: "pattern",
          prompt: "س",
          options: ["1", "2", "3", "4"],
          cycle: ["شمس", "قمر"],
          shownCount: 5,
        },
        answer: "قمر",
      }),
    ).toBe("الدورة: شمس، قمر — العناصر المعروضة: 5");
  });
});

describe("parseReviewCliArgs", () => {
  const fullConfirmation = [
    "--approve",
    "7",
    "--confirm-msa",
    "--confirm-answer",
    "--confirm-tier",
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
        "--confirm-answer",
        "--confirm-tier",
      ]),
    ).toEqual({
      help: false,
      mode: "approve-batch",
    });
    expect(parseReviewCliArgs(["--summary"])).toEqual({
      help: false,
      mode: "summary",
      sampleSize: DEFAULT_BLITZ_SAMPLE_SIZE,
    });
    expect(parseReviewCliArgs(["--summary", "--sample", "6"])).toEqual({
      help: false,
      mode: "summary",
      sampleSize: 6,
    });
  });

  it("rejects partial confirmations, stray flags, conflicting modes, and bad ids", () => {
    expect(() => parseReviewCliArgs(["--approve", "7", "--confirm-msa"])).toThrow(
      "Missing review confirmation(s)",
    );
    expect(() =>
      parseReviewCliArgs(["--approve-batch", "--confirm-msa", "--confirm-tier"]),
    ).toThrow("Missing review confirmation(s)");
    expect(() => parseReviewCliArgs(["--confirm-answer"])).toThrow(
      "Confirmation flags require --approve <id>",
    );
    expect(() => parseReviewCliArgs(["--summary", "--confirm-msa"])).toThrow(
      "Confirmation flags require --approve <id>",
    );
    expect(() => parseReviewCliArgs(["--sample", "5"])).toThrow(
      "--sample requires --summary",
    );
    expect(() => parseReviewCliArgs(["--summary", "--sample", "0"])).toThrow(
      "--sample must be a positive integer",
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
        "--confirm-answer",
        "--confirm-tier",
      ]),
    ).toThrow("Choose only one mode");
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        "abc",
        "--confirm-msa",
        "--confirm-answer",
        "--confirm-tier",
      ]),
    ).toThrow("numeric blitz_questions id");
  });
});

describe("batch verification, summary, and chunked approval", () => {
  function draftRow(
    id: number,
    content: BlitzQuestionContent,
  ): Record<string, unknown> {
    return {
      id,
      type: content.type,
      tier: content.tier,
      payload: content.payload,
      answer: content.answer,
      status: "draft",
    };
  }

  const TIER_2_SEQUENCE: BlitzQuestionContent = {
    type: "sequence",
    tier: 2,
    payload: {
      kind: "sequence",
      prompt: "ما العدد الناقص في المتتالية؟ 10، 15، ؟، 25",
      options: ["20", "18", "22", "30"],
      rule: { kind: "arithmetic", start: 10, step: 5 },
      missingIndex: 2,
      termsCount: 4,
    },
    answer: "20",
  };

  const TIER_3_PATTERN: BlitzQuestionContent = {
    type: "pattern",
    tier: 3,
    payload: {
      kind: "pattern",
      prompt: "ما العنصر التالي في النمط؟ فجر، ظهر، عشاء، فجر",
      options: ["ظهر", "عشاء", "فجر", "نور"],
      cycle: ["فجر", "ظهر", "عشاء"],
      shownCount: 4,
    },
    answer: "ظهر",
  };

  it("rejects mismatched recomputed answers and mistiered rows in verifyReviewableBlitzItem", () => {
    expect(() =>
      verifyReviewableBlitzItem(draftRow(1, { ...ARITHMETIC, answer: "11" })),
    ).toThrow("independent answer recomputation");

    expect(() =>
      verifyReviewableBlitzItem(draftRow(2, { ...ARITHMETIC, tier: 3 })),
    ).toThrow("tier difficulty verification");
  });

  it("rejects the entire batch before any approval if one row fails verification", async () => {
    const approveChunk = vi.fn();

    await expect(
      approveBlitzReviewBatch({
        fetchDraftRows: async () => [
          draftRow(1, ARITHMETIC),
          draftRow(2, { ...ARITHMETIC, answer: "11" }),
        ],
        approveChunk,
      }),
    ).rejects.toThrow("independent answer recomputation");

    expect(approveChunk).not.toHaveBeenCalled();
  });

  it("summarizes tiers/types and draws a stratified sample across buckets", () => {
    const verified = verifyReviewableBlitzBatch([
      draftRow(1, ARITHMETIC),
      draftRow(2, ARITHMETIC),
      draftRow(3, ODD_ONE_OUT),
      draftRow(4, TIER_2_SEQUENCE),
      draftRow(5, TIER_3_PATTERN),
    ]);

    const summary = summarizeBlitzReviewBatch(verified);
    expect(summary.total).toBe(5);
    expect(summary.byTier).toEqual({ 1: 3, 2: 1, 3: 1 });
    expect(summary.byType).toEqual({
      arithmetic: 2,
      sequence: 1,
      odd_one_out: 1,
      pattern: 1,
    });
    expect(summary.oddOneOutCategories).toEqual(["الحيوانات", "الفواكه"]);

    const sample = selectBlitzReviewSample(verified, 4);
    expect(sample.map((item) => item.id)).toEqual([1, 3, 4, 5]);

    const lines = formatBlitzBatchSummary(verified, 4);
    expect(lines[0]).toBe("Draft blitz batch summary: 5 question(s).");
    expect(lines.join("\n")).toContain("Review sample (4 of 5):");
  });

  it("approves verified drafts in chunks of BLITZ_APPROVE_CHUNK_SIZE", async () => {
    const rows = Array.from({ length: 450 }, (_, index) =>
      draftRow(index + 1, ARITHMETIC),
    );
    const approveChunk = vi.fn(async (ids: readonly number[]) => ids.length);

    const result = await approveBlitzReviewBatch({
      fetchDraftRows: async () => rows,
      approveChunk,
    });

    expect(result.approved).toBe(450);
    expect(result.summary.total).toBe(450);
    expect(result.sample).toHaveLength(DEFAULT_BLITZ_SAMPLE_SIZE);
    expect(formatBlitzBatchSummaryLines(result.summary)).toContain(
      "  Tier 1: 450 (arithmetic=450, sequence=0, odd_one_out=0, pattern=0)",
    );
    expect(approveChunk).toHaveBeenCalledTimes(3);
    expect(approveChunk.mock.calls.map((call) => call[0].length)).toEqual([
      BLITZ_APPROVE_CHUNK_SIZE,
      BLITZ_APPROVE_CHUNK_SIZE,
      50,
    ]);
  });

  it("returns zero approved when no drafts are waiting", async () => {
    const approveChunk = vi.fn();
    const result = await approveBlitzReviewBatch({
      fetchDraftRows: async () => [],
      approveChunk,
    });

    expect(result.approved).toBe(0);
    expect(approveChunk).not.toHaveBeenCalled();
  });
});
