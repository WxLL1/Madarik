import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeededRandom as createStringSeededRandom, shuffle } from "./shuffle";
import type { RandomSource } from "./shuffle";

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(1_664_525, state) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("shuffle", () => {
  it("returns a fresh empty array without calling the random source", () => {
    const input: number[] = [];
    const random = vi.fn(() => 0);

    const result = shuffle(input, random);

    expect(result).toEqual([]);
    expect(result).not.toBe(input);
    expect(random).not.toHaveBeenCalled();
  });

  it("returns a copied singleton without calling the random source", () => {
    const input = ["only"];
    const random = vi.fn(() => 0);

    const result = shuffle(input, random);

    expect(result).toEqual(input);
    expect(result).not.toBe(input);
    expect(random).not.toHaveBeenCalled();
  });

  it("follows Fisher–Yates swaps in reverse index order", () => {
    const input = ["a", "b", "c", "d"];
    const random = vi
      .fn(() => 0)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.999_999);

    expect(shuffle(input, random)).toEqual(["d", "b", "a", "c"]);
    expect(random).toHaveBeenCalledTimes(3);
    expect(input).toEqual(["a", "b", "c", "d"]);
  });

  it("accepts zero and values immediately below one as RNG boundaries", () => {
    expect(shuffle([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffle([1, 2, 3, 4], () => 1 - Number.EPSILON)).toEqual([1, 2, 3, 4]);
  });

  it.each([
    { upperSwap: 0, lowerSwap: 0, expected: [2, 3, 1] },
    { upperSwap: 0, lowerSwap: 1, expected: [3, 2, 1] },
    { upperSwap: 1, lowerSwap: 0, expected: [3, 1, 2] },
    { upperSwap: 1, lowerSwap: 1, expected: [1, 3, 2] },
    { upperSwap: 2, lowerSwap: 0, expected: [2, 1, 3] },
    { upperSwap: 2, lowerSwap: 1, expected: [1, 2, 3] },
  ])(
    "can produce permutation $expected with unbiased index selection",
    ({ upperSwap, lowerSwap, expected }) => {
      const random = vi
        .fn(() => 0)
        .mockReturnValueOnce(upperSwap / 3)
        .mockReturnValueOnce(lowerSwap / 2);

      expect(shuffle([1, 2, 3], random)).toEqual(expected);
      expect(random).toHaveBeenCalledTimes(2);
    },
  );

  it("is reproducible with a seeded injectable random source", () => {
    const input = Array.from({ length: 16 }, (_, index) => index);

    const first = shuffle(input, createSeededRandom(42));
    const second = shuffle(input, createSeededRandom(42));

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first).toHaveLength(input.length);
    expect([...first].sort((a, b) => a - b)).toEqual(input);
    expect(input).toEqual(Array.from({ length: 16 }, (_, index) => index));
  });

  it("does not mutate a frozen input and preserves item identities and duplicates", () => {
    const first = { id: 1 };
    const second = { id: 2 };
    const input = Object.freeze([first, second, first]);

    const result = shuffle(input, createSeededRandom(7));

    expect(input).toEqual([first, second, first]);
    expect(result).toHaveLength(3);
    expect(result.filter((item) => item === first)).toHaveLength(2);
    expect(result.filter((item) => item === second)).toHaveLength(1);
  });

  it("uses Math.random by default", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    expect(shuffle(["a", "b", "c"])).toEqual(["b", "c", "a"]);
  });

  it.each([
    -Number.EPSILON,
    -1,
    1,
    1 + Number.EPSILON,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])("rejects out-of-contract RNG value %s", (value) => {
    const input = [1, 2, 3];

    expect(() => shuffle(input, () => value)).toThrow(RangeError);
    expect(input).toEqual([1, 2, 3]);
  });

  it("leaves the source untouched when a later RNG value is invalid", () => {
    const input = [1, 2, 3, 4];
    const random = vi
      .fn(() => 0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1);

    expect(() => shuffle(input, random)).toThrow(RangeError);
    expect(input).toEqual([1, 2, 3, 4]);
  });
});

describe("createSeededRandom", () => {
  it("produces deterministic [0, 1) numbers per string seed", () => {
    const first = createStringSeededRandom("2026-12-09:word-a|word-b");
    const second = createStringSeededRandom("2026-12-09:word-a|word-b");
    const different = createStringSeededRandom("2026-12-09:word-b|word-a");

    const seqA = Array.from({ length: 8 }, () => first());
    const seqB = Array.from({ length: 8 }, () => second());
    const seqC = Array.from({ length: 8 }, () => different());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
