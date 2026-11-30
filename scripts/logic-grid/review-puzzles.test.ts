import { describe, expect, it } from "vitest";

import type { LogicContent } from "../../lib/game/logic-grid";
import {
  formatLogicForReview,
  parseReviewCliArgs,
  parseReviewableLogic,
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
        relation: { kind: "isNot", category: 1, item: 1, primary: 2 },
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
    expect(() => parseReviewCliArgs(["--confirm-msa"])).toThrow(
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
        "--confirm-solvable",
        "--confirm-fit",
      ]),
    ).toThrow("numeric logic_puzzles id");
  });
});
