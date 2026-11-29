import { describe, expect, it } from "vitest";

import {
  nextReverseRecallLength,
  resolveNBackLevel,
  resolveSudokuUnlocks,
  reverseRecallDisplayMs,
} from "./adaptive";

describe("resolveSudokuUnlocks", () => {
  it("starts with only 4×4 unlocked", () => {
    expect(resolveSudokuUnlocks({ 4: 0, 6: 0, 9: 0 })).toEqual({
      unlocked: { 4: true, 6: false, 9: false },
      remainingToNext: 3,
    });
  });

  it("reports the remaining solves toward 6×6", () => {
    expect(resolveSudokuUnlocks({ 4: 2, 6: 0, 9: 0 }).remainingToNext).toBe(1);
    expect(resolveSudokuUnlocks({ 4: 1, 6: 0, 9: 0 }).remainingToNext).toBe(2);
  });

  it("opens 6×6 after exactly 3 solved 4×4", () => {
    expect(resolveSudokuUnlocks({ 4: 2, 6: 0, 9: 0 }).unlocked[6]).toBe(false);
    expect(resolveSudokuUnlocks({ 4: 3, 6: 0, 9: 0 }).unlocked[6]).toBe(true);
    expect(resolveSudokuUnlocks({ 4: 10, 6: 0, 9: 0 }).unlocked[6]).toBe(true);
  });

  it("opens 9×9 after exactly 3 solved 6×6, regardless of the 4×4 count", () => {
    expect(resolveSudokuUnlocks({ 4: 3, 6: 2, 9: 0 })).toEqual({
      unlocked: { 4: true, 6: true, 9: false },
      remainingToNext: 1,
    });
    expect(resolveSudokuUnlocks({ 4: 3, 6: 3, 9: 0 })).toEqual({
      unlocked: { 4: true, 6: true, 9: true },
      remainingToNext: null,
    });
  });

  it("keeps the remaining count pointing at the next locked size", () => {
    expect(resolveSudokuUnlocks({ 4: 0, 6: 0, 9: 0 }).remainingToNext).toBe(3);
    expect(resolveSudokuUnlocks({ 4: 3, 6: 0, 9: 0 }).remainingToNext).toBe(3);
    expect(resolveSudokuUnlocks({ 4: 3, 6: 3, 9: 0 }).remainingToNext).toBeNull();
  });

  it.each([
    { 4: -1, 6: 0, 9: 0 },
    { 4: 0, 6: 1.5, 9: 0 },
    { 4: 0, 6: 0, 9: Number.NaN },
  ])("rejects invalid solve counts %s", (solves) => {
    expect(() => resolveSudokuUnlocks(solves)).toThrow(RangeError);
  });
});

describe("resolveNBackLevel", () => {
  it("starts and stays at 2-Back until three qualifying sessions", () => {
    expect(resolveNBackLevel(2, 0)).toBe(2);
    expect(resolveNBackLevel(2, 2)).toBe(2);
  });

  it("promotes to 3-Back on the third qualifying session", () => {
    expect(resolveNBackLevel(2, 3)).toBe(3);
    expect(resolveNBackLevel(2, 10)).toBe(3);
  });

  it("counts cumulative qualifying sessions, not consecutive ones", () => {
    // A sub-80% session never decrements the cumulative count.
    expect(resolveNBackLevel(2, 3)).toBe(3);
  });

  it("keeps 3-Back as the ceiling", () => {
    expect(resolveNBackLevel(3, 0)).toBe(3);
    expect(resolveNBackLevel(3, 10)).toBe(3);
  });

  it.each([1, 4, 0, 2.5])("rejects an invalid current level %s", (level) => {
    expect(() => resolveNBackLevel(level, 0)).toThrow(RangeError);
  });

  it.each([-1, 1.5, Number.NaN])(
    "rejects invalid qualifying sessions %s",
    (sessions) => {
      expect(() => resolveNBackLevel(2, sessions)).toThrow(RangeError);
    },
  );
});

describe("nextReverseRecallLength", () => {
  it("starts at length 3 and grows by one on success", () => {
    expect(nextReverseRecallLength(3, true)).toBe(4);
    expect(nextReverseRecallLength(7, true)).toBe(8);
  });

  it("caps the length at 9", () => {
    expect(nextReverseRecallLength(9, true)).toBe(9);
    expect(nextReverseRecallLength(8, true)).toBe(9);
  });

  it("repeats the same length on a mistake", () => {
    expect(nextReverseRecallLength(3, false)).toBe(3);
    expect(nextReverseRecallLength(9, false)).toBe(9);
  });

  it.each([2, 10, 0, 3.5, Number.NaN])(
    "rejects an invalid sequence length %s",
    (length) => {
      expect(() => nextReverseRecallLength(length, true)).toThrow(RangeError);
    },
  );
});

describe("reverseRecallDisplayMs", () => {
  it("gives 600 ms per digit", () => {
    expect(reverseRecallDisplayMs(3)).toBe(1_800);
    expect(reverseRecallDisplayMs(4)).toBe(2_400);
    expect(reverseRecallDisplayMs(9)).toBe(5_400);
  });

  it("never shows for less than 1.5 s", () => {
    expect(reverseRecallDisplayMs(3)).toBeGreaterThanOrEqual(1_500);
  });

  it.each([2, 10, 1.5, Number.NaN])(
    "rejects an invalid sequence length %s",
    (length) => {
      expect(() => reverseRecallDisplayMs(length)).toThrow(RangeError);
    },
  );
});
