import { describe, expect, it } from "vitest";

import type { BlitzQuestionContent } from "../../lib/game/speed-blitz";
import {
  formatBlitzForReview,
  formatMachineMetadata,
  parseReviewCliArgs,
  parseReviewableBlitz,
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

  it("parses an approval only with every checklist flag", () => {
    expect(parseReviewCliArgs(fullConfirmation)).toEqual({
      help: false,
      mode: "approve",
      id: 7,
    });
  });

  it("rejects partial confirmations, stray flags, and bad ids", () => {
    expect(() => parseReviewCliArgs(["--approve", "7", "--confirm-msa"])).toThrow(
      "Missing review confirmation(s)",
    );
    expect(() => parseReviewCliArgs(["--confirm-answer"])).toThrow(
      "Confirmation flags require --approve <id>",
    );
    expect(() => parseReviewCliArgs(["--list", ...fullConfirmation])).toThrow(
      "--list cannot be combined with --approve",
    );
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
