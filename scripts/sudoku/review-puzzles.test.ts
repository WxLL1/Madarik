import { describe, expect, it } from "vitest";

import type { SudokuContent } from "../../lib/game/sudoku";
import {
  formatSudokuForReview,
  parseReviewCliArgs,
  parseReviewableSudoku,
} from "./review-puzzles";

const SOLUTION = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

const GIVENS = [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1];

const CONTENT: SudokuContent = {
  size: 4,
  payload: { givens: GIVENS },
  solution: SOLUTION,
};

describe("parseReviewableSudoku", () => {
  it("accepts a draft row whose content passes the shared contract", () => {
    const reviewable = parseReviewableSudoku({
      id: 31,
      size: 4,
      payload: { givens: GIVENS },
      solution: SOLUTION,
      status: "draft",
    });

    expect(reviewable.id).toBe(31);
    expect(reviewable.content).toEqual(CONTENT);
  });

  it("rejects approved rows, malformed rows, and invalid content", () => {
    expect(() =>
      parseReviewableSudoku({
        id: 31,
        size: 4,
        payload: { givens: GIVENS },
        solution: SOLUTION,
        status: "approved",
      }),
    ).toThrow("not a draft");

    expect(() =>
      parseReviewableSudoku({
        id: "31",
        size: 4,
        payload: {},
        solution: null,
        status: "draft",
      }),
    ).toThrow("Invalid sudoku review row");

    expect(() =>
      parseReviewableSudoku({
        id: 31,
        size: 4,
        payload: { givens: [1, 2, 3] },
        solution: SOLUTION,
        status: "draft",
      }),
    ).toThrow("invalid content");
  });
});

describe("formatSudokuForReview", () => {
  it("renders the givens with box separators and empty-cell dots", () => {
    const lines = formatSudokuForReview(CONTENT);

    expect(lines[0]).toBe("4×4 (2×2 boxes) — 8 given(s)");
    expect(lines[1]).toBe("1 · | 3 ·");
    expect(lines[2]).toBe("· 4 | · 2");
    expect(lines[3]).toBe("— — + — —");
    expect(lines[4]).toBe("2 · | 4 ·");
    expect(lines[5]).toBe("· 3 | · 1");
    expect(lines).toHaveLength(6);
  });
});

describe("parseReviewCliArgs", () => {
  const fullConfirmation = [
    "--approve",
    "31",
    "--confirm-givens",
    "--confirm-difficulty",
    "--confirm-playability",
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
      id: 31,
    });
  });

  it("rejects partial confirmations, stray flags, and bad ids", () => {
    expect(() => parseReviewCliArgs(["--approve", "31", "--confirm-givens"])).toThrow(
      "Missing review confirmation(s)",
    );
    expect(() => parseReviewCliArgs(["--confirm-givens"])).toThrow(
      "Confirmation flags require --approve <id>",
    );
    expect(() => parseReviewCliArgs(["--list", ...fullConfirmation])).toThrow(
      "--list cannot be combined with --approve",
    );
    expect(() =>
      parseReviewCliArgs([
        "--approve",
        "abc",
        "--confirm-givens",
        "--confirm-difficulty",
        "--confirm-playability",
      ]),
    ).toThrow("numeric sudoku_puzzles id");
  });
});
