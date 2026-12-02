import { describe, expect, it } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import {
  formatPuzzleForReview,
  formatPuzzleReviewSummary,
  parseReviewablePuzzle,
  parseReviewCliArgs,
  REVIEW_CHECKLIST,
} from "./review-puzzles";

function createPuzzle(index: number): Puzzle {
  return {
    id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `لفظ${index}_${difficulty}_${word}`),
    })),
  };
}

function createRow(
  index: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: createPuzzle(index).id,
    type: "word_connections",
    payload: createPuzzle(index),
    status: "draft",
    usage: "bank",
    publish_date: null,
    ...overrides,
  };
}

const allConfirmations = [
  "--confirm-msa",
  "--confirm-grouping",
  "--confirm-labels",
  "--confirm-difficulty",
  "--confirm-safety",
];

describe("REVIEW_CHECKLIST", () => {
  it("keeps the five PRD review points in fixed order", () => {
    expect(REVIEW_CHECKLIST.map((item) => item.flag)).toEqual([
      "--confirm-msa",
      "--confirm-grouping",
      "--confirm-labels",
      "--confirm-difficulty",
      "--confirm-safety",
    ]);
  });
});

describe("parseReviewablePuzzle", () => {
  it("accepts an unscheduled draft with valid content", () => {
    const puzzle = createPuzzle(0);

    expect(parseReviewablePuzzle(createRow(0))).toEqual({
      id: puzzle.id,
      usage: "bank",
      payload: puzzle,
    });
  });

  it.each([
    {
      name: "an already approved puzzle",
      row: createRow(0, { status: "approved" }),
      message: "not a draft",
    },
    {
      name: "a scheduled draft",
      row: createRow(0, { publish_date: "2026-02-01" }),
      message: "already has publish_date",
    },
    {
      name: "invalid content",
      row: createRow(0, { payload: { groups: [] } }),
      message: "invalid content",
    },
    {
      name: "a payload identity mismatch",
      row: createRow(0, { payload: createPuzzle(1) }),
      message: "does not match its payload identity",
    },
  ])("rejects $name", ({ row, message }) => {
    expect(() => parseReviewablePuzzle(row)).toThrow(message);
  });
});

describe("formatPuzzleForReview", () => {
  it("renders every group with its difficulty, label, and words", () => {
    const lines = formatPuzzleForReview(createPuzzle(0));

    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe("1 | مجموعة 1 | لفظ0_1_1، لفظ0_1_2، لفظ0_1_3، لفظ0_1_4");
    expect(lines.at(-1)).toBe("4 | مجموعة 4 | لفظ0_4_1، لفظ0_4_2، لفظ0_4_3، لفظ0_4_4");
  });
});

describe("formatPuzzleReviewSummary", () => {
  it("summarizes bank and daily draft counts", () => {
    const lines = formatPuzzleReviewSummary([
      { id: createPuzzle(0).id, usage: "bank", payload: createPuzzle(0) },
      { id: createPuzzle(1).id, usage: "daily", payload: createPuzzle(1) },
    ]);

    expect(lines[0]).toBe("Draft puzzles waiting for review: 2 (bank: 1, daily: 1)");
    expect(lines[1]).toContain("[bank]");
    expect(lines[2]).toContain("[daily]");
  });
});

describe("parseReviewCliArgs", () => {
  it("defaults to listing drafts and supports --summary and --usage", () => {
    expect(parseReviewCliArgs([])).toEqual({
      help: false,
      mode: "list",
      usage: undefined,
    });
    expect(parseReviewCliArgs(["--list", "--usage", "bank"])).toEqual({
      help: false,
      mode: "list",
      usage: "bank",
    });
    expect(parseReviewCliArgs(["--summary", "--usage", "daily"])).toEqual({
      help: false,
      mode: "summary",
      usage: "daily",
    });
    expect(parseReviewCliArgs(["--help"])).toEqual({ help: true });
  });

  it("accepts an approval only with all five confirmations", () => {
    expect(
      parseReviewCliArgs(["--approve", createPuzzle(0).id, ...allConfirmations]),
    ).toEqual({ help: false, mode: "approve", id: createPuzzle(0).id });
  });

  it("requires every checklist point separately", () => {
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        createPuzzle(0).id,
        ...allConfirmations.slice(0, 4),
      ]),
    ).toThrow("Missing review confirmation(s): --confirm-safety");
  });

  it("rejects conflicting flags", () => {
    expect(() => parseReviewCliArgs(allConfirmations)).toThrow(
      "Confirmation flags require --approve",
    );
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        createPuzzle(0).id,
        "--list",
        ...allConfirmations,
      ]),
    ).toThrow("--list, --summary, and --usage cannot be combined with --approve");
    expect(() => parseReviewCliArgs(["--list", "--summary"])).toThrow(
      "--list cannot be combined with --summary",
    );
  });
});
