import { describe, expect, it, vi } from "vitest";

import {
  createMatrixGame,
  generateMatrixPattern,
  getMatrixLevelConfig,
  isMatrixPatternMatch,
  MATRIX_GRID_THRESHOLDS,
  MATRIX_MAX_LEVEL,
  MATRIX_REVEAL_DURATION_MS,
  MATRIX_STARTING_LIVES,
  submitCappedMatrixSelection,
  submitMatrixSelection,
  updateMatrixBestLevel,
  type MatrixGameState,
  type MatrixGridThresholds,
  type MatrixRandom,
} from "./matrix";

const ALMOST_ONE = 1 - Number.EPSILON;
// The PRD leaves grid thresholds unspecified, so tests exercise an explicit policy.
const TEST_THRESHOLDS: MatrixGridThresholds = {
  fourByFourStartLevel: 4,
  fiveByFiveStartLevel: 7,
  sixBySixStartLevel: 10,
};

function sequenceRandom(...values: number[]): MatrixRandom {
  let index = 0;

  return () => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value!;
  };
}

describe("matrix level configuration", () => {
  it("starts with a 3x3 grid, three lit tiles, and three lives", () => {
    expect(MATRIX_REVEAL_DURATION_MS).toBe(2_000);
    expect(MATRIX_STARTING_LIVES).toBe(3);
    expect(getMatrixLevelConfig(1, TEST_THRESHOLDS)).toEqual({
      level: 1,
      gridSize: 3,
      tileCount: 9,
      litCount: 3,
    });
    expect(createMatrixGame(() => 0)).toEqual({
      status: "playing",
      level: 1,
      lives: 3,
      gridSize: 3,
      pattern: [0, 1, 2],
    });
  });

  it.each([
    [1, 3, 9, 3],
    [2, 3, 9, 4],
    [3, 3, 9, 5],
    [4, 4, 16, 6],
    [5, 4, 16, 7],
    [6, 4, 16, 8],
    [7, 5, 25, 9],
    [8, 5, 25, 10],
    [9, 5, 25, 11],
    [10, 6, 36, 12],
    [11, 6, 36, 13],
    [34, 6, 36, 36],
  ])(
    "maps level %i to grid %i, %i tiles, and %i lit tiles",
    (level, gridSize, tileCount, litCount) => {
      expect(getMatrixLevelConfig(level, TEST_THRESHOLDS)).toEqual({
        level,
        gridSize,
        tileCount,
        litCount,
      });
    },
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid level %s",
    (level) => {
      expect(() => getMatrixLevelConfig(level, TEST_THRESHOLDS)).toThrow(RangeError);
    },
  );

  it("rejects a level whose required lit tiles exceed the 6x6 board", () => {
    expect(() => getMatrixLevelConfig(35, TEST_THRESHOLDS)).toThrow(/37 lit tiles/);
  });

  it("keeps the unspecified progression policy caller-controlled", () => {
    const laterThresholds: MatrixGridThresholds = {
      fourByFourStartLevel: 3,
      fiveByFiveStartLevel: 5,
      sixBySixStartLevel: 8,
    };

    expect(getMatrixLevelConfig(3, laterThresholds).gridSize).toBe(4);
    expect(getMatrixLevelConfig(5, laterThresholds).gridSize).toBe(5);
    expect(getMatrixLevelConfig(8, laterThresholds).gridSize).toBe(6);
  });

  it.each([
    { fourByFourStartLevel: 1, fiveByFiveStartLevel: 7, sixBySixStartLevel: 10 },
    { fourByFourStartLevel: 4, fiveByFiveStartLevel: 4, sixBySixStartLevel: 10 },
    { fourByFourStartLevel: 4, fiveByFiveStartLevel: 8, sixBySixStartLevel: 7 },
    { fourByFourStartLevel: 4.5, fiveByFiveStartLevel: 7, sixBySixStartLevel: 10 },
  ])("rejects invalid grid thresholds %#", (thresholds) => {
    expect(() => getMatrixLevelConfig(1, thresholds)).toThrow(RangeError);
  });
});

describe("matrix pattern generation", () => {
  it.each([1, 3, 4, 7, 10, 34])(
    "generates the exact number of unique in-bounds indices for level %i",
    (level) => {
      const random = sequenceRandom(0.13, 0.97, 0.42, 0, 0.71, 0.25, ALMOST_ONE);
      const config = getMatrixLevelConfig(level, TEST_THRESHOLDS);
      const pattern = generateMatrixPattern(config, random);

      expect(pattern).toHaveLength(config.litCount);
      expect(new Set(pattern).size).toBe(config.litCount);
      expect(pattern).toEqual([...pattern].sort((a, b) => a - b));
      for (const index of pattern) {
        expect(Number.isInteger(index)).toBe(true);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(config.tileCount);
      }
    },
  );

  it("supports the inclusive lower RNG boundary", () => {
    expect(
      generateMatrixPattern(getMatrixLevelConfig(1, TEST_THRESHOLDS), () => 0),
    ).toEqual([0, 1, 2]);
  });

  it("supports values immediately below the exclusive upper RNG boundary", () => {
    expect(
      generateMatrixPattern(getMatrixLevelConfig(1, TEST_THRESHOLDS), () => ALMOST_ONE),
    ).toEqual([0, 1, 8]);
  });

  it("terminates with a degenerate constant RNG without duplicate indices", () => {
    const random = vi.fn(() => 0.5);

    const pattern = generateMatrixPattern(
      getMatrixLevelConfig(10, TEST_THRESHOLDS),
      random,
    );

    expect(pattern).toHaveLength(12);
    expect(new Set(pattern).size).toBe(12);
    expect(random).toHaveBeenCalledTimes(12);
  });

  it("is deterministic for an injected random sequence", () => {
    const values = [0.2, 0.8, 0.4, 0.6, 0.1];

    const config = getMatrixLevelConfig(4, TEST_THRESHOLDS);

    expect(generateMatrixPattern(config, sequenceRandom(...values))).toEqual(
      generateMatrixPattern(config, sequenceRandom(...values)),
    );
  });

  it.each([
    -Number.EPSILON,
    -1,
    1,
    1.01,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])("rejects out-of-contract RNG value %s", (value) => {
    expect(() =>
      generateMatrixPattern(getMatrixLevelConfig(1, TEST_THRESHOLDS), () => value),
    ).toThrow(/finite value in \[0, 1\)/);
  });
});

describe("matrix answer matching", () => {
  it("accepts exactly the same indices regardless of selection order", () => {
    expect(isMatrixPatternMatch([0, 4, 8], [8, 0, 4])).toBe(true);
  });

  it.each([
    [
      [0, 1, 2],
      [0, 1, 3],
    ],
    [
      [0, 1, 2],
      [0, 1],
    ],
    [
      [0, 1, 2],
      [0, 1, 2, 3],
    ],
    [
      [0, 1, 2],
      [0, 0, 1],
    ],
    [
      [0, 1, 2],
      [0, 1, 9],
    ],
    [
      [0, 1, 2],
      [0, 1, 1.5],
    ],
  ])("rejects a non-matching selection %#", (pattern, selection) => {
    expect(isMatrixPatternMatch(pattern, selection)).toBe(false);
  });

  it("does not mutate the pattern or selection", () => {
    const pattern = [0, 4, 8];
    const selection = [8, 0, 4];

    isMatrixPatternMatch(pattern, selection);

    expect(pattern).toEqual([0, 4, 8]);
    expect(selection).toEqual([8, 0, 4]);
  });
});

describe("matrix game progression", () => {
  it("advances exactly one level and one lit tile per success", () => {
    let state = createMatrixGame(() => 0);

    for (let nextLevel = 2; nextLevel <= 11; nextLevel += 1) {
      state = submitMatrixSelection(state, state.pattern, TEST_THRESHOLDS, () => 0);
      const config = getMatrixLevelConfig(nextLevel, TEST_THRESHOLDS);

      expect(state.status).toBe("playing");
      expect(state.level).toBe(nextLevel);
      expect(state.lives).toBe(3);
      expect(state.gridSize).toBe(config.gridSize);
      expect(state.pattern).toHaveLength(config.litCount);
      expect(state.pattern).toEqual(
        Array.from({ length: config.litCount }, (_, index) => index),
      );
    }

    expect(getMatrixLevelConfig(state.level, TEST_THRESHOLDS).gridSize).toBe(6);
  });

  it("grows the grid at the exact level boundaries without resetting lives", () => {
    let state = createMatrixGame(() => 0);
    state = { ...state, lives: 2 };

    for (const boundary of [4, 7, 10]) {
      while (state.level < boundary) {
        state = submitMatrixSelection(state, state.pattern, TEST_THRESHOLDS, () => 0);
      }

      expect(state.level).toBe(boundary);
      expect(state.lives).toBe(2);
      expect(state.gridSize).toBe(boundary === 4 ? 4 : boundary === 7 ? 5 : 6);
      expect(getMatrixLevelConfig(state.level, TEST_THRESHOLDS).gridSize).toBe(
        state.gridSize,
      );
    }
  });

  it("loses one life and generates a new pattern at the repeated level", () => {
    const initial = createMatrixGame(() => 0);
    const random = vi.fn(() => ALMOST_ONE);

    const next = submitMatrixSelection(initial, [3, 4, 5], TEST_THRESHOLDS, random);

    expect(next).toEqual({
      status: "playing",
      level: 1,
      lives: 2,
      gridSize: 3,
      pattern: [0, 1, 8],
    });
    expect(next.pattern).not.toBe(initial.pattern);
    expect(random).toHaveBeenCalledTimes(3);
    expect(initial).toEqual({
      status: "playing",
      level: 1,
      lives: 3,
      gridSize: 3,
      pattern: [0, 1, 2],
    });
  });

  it("ends at zero lives after three wrong answers", () => {
    let state = createMatrixGame(() => 0);

    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, () => ALMOST_ONE);
    expect(state).toMatchObject({ status: "playing", lives: 2, level: 1 });

    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, () => 0);
    expect(state).toMatchObject({ status: "playing", lives: 1, level: 1 });

    const finalRandom = vi.fn(() => 0.5);
    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, finalRandom);

    expect(state).toEqual({
      status: "game_over",
      level: 1,
      lives: 0,
      gridSize: 3,
      pattern: [],
    });
    expect(finalRandom).not.toHaveBeenCalled();
  });

  it("keeps the reached level as the score when game over happens on a later level", () => {
    let state = createMatrixGame(() => 0);
    state = submitMatrixSelection(state, state.pattern, TEST_THRESHOLDS, () => 0);

    expect(state.level).toBe(2);

    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, () => 0);
    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, () => 0);
    state = submitMatrixSelection(state, [], TEST_THRESHOLDS, () => 0);

    expect(state).toEqual({
      status: "game_over",
      level: 2,
      lives: 0,
      gridSize: 3,
      pattern: [],
    });
    expect(updateMatrixBestLevel(1, state.level)).toBe(2);
  });

  it("ignores submissions after game over without consuming RNG", () => {
    const terminal = {
      status: "game_over",
      level: 4,
      lives: 0,
      gridSize: 4,
      pattern: [],
    } as const;
    const random = vi.fn(() => 0.5);

    expect(submitMatrixSelection(terminal, [0, 1, 2], TEST_THRESHOLDS, random)).toBe(
      terminal,
    );
    expect(random).not.toHaveBeenCalled();
  });

  it("does not mutate the prior state on success", () => {
    const initial = createMatrixGame(() => 0);
    const snapshot = { ...initial, pattern: [...initial.pattern] };

    submitMatrixSelection(initial, [2, 0, 1], TEST_THRESHOLDS, () => ALMOST_ONE);

    expect(initial).toEqual(snapshot);
  });
});

describe("matrix production thresholds", () => {
  it("grows the grid at the founder-approved levels 4, 9, and 14", () => {
    expect(MATRIX_GRID_THRESHOLDS).toEqual({
      fourByFourStartLevel: 4,
      fiveByFiveStartLevel: 9,
      sixBySixStartLevel: 14,
    });
    expect(getMatrixLevelConfig(3, MATRIX_GRID_THRESHOLDS).gridSize).toBe(3);
    expect(getMatrixLevelConfig(4, MATRIX_GRID_THRESHOLDS).gridSize).toBe(4);
    expect(getMatrixLevelConfig(8, MATRIX_GRID_THRESHOLDS).gridSize).toBe(4);
    expect(getMatrixLevelConfig(9, MATRIX_GRID_THRESHOLDS).gridSize).toBe(5);
    expect(getMatrixLevelConfig(13, MATRIX_GRID_THRESHOLDS).gridSize).toBe(5);
    expect(getMatrixLevelConfig(14, MATRIX_GRID_THRESHOLDS).gridSize).toBe(6);
  });

  it("grows every grid before its overflow boundary so level 35 is unreachable", () => {
    // A grid of size s overflows once level + 2 exceeds s²; the growth to the
    // next size must happen first for the cap below to be exact.
    expect(MATRIX_GRID_THRESHOLDS.fourByFourStartLevel).toBeLessThanOrEqual(7);
    expect(MATRIX_GRID_THRESHOLDS.fiveByFiveStartLevel).toBeLessThanOrEqual(14);
    expect(MATRIX_GRID_THRESHOLDS.sixBySixStartLevel).toBeLessThanOrEqual(23);
    expect(MATRIX_MAX_LEVEL).toBe(34);
    expect(
      getMatrixLevelConfig(MATRIX_MAX_LEVEL, MATRIX_GRID_THRESHOLDS),
    ).toMatchObject({
      gridSize: 6,
      tileCount: 36,
      litCount: 36,
    });
    expect(() =>
      getMatrixLevelConfig(MATRIX_MAX_LEVEL + 1, MATRIX_GRID_THRESHOLDS),
    ).toThrow(RangeError);
  });
});

describe("capped matrix submission", () => {
  it("advances one level per correct answer below the cap", () => {
    const initial = createMatrixGame(() => 0);

    const next = submitCappedMatrixSelection(
      initial,
      initial.pattern,
      MATRIX_GRID_THRESHOLDS,
      () => 0,
    );

    expect(next).toMatchObject({ status: "playing", level: 2, lives: 3 });
  });

  it("loses a life and repeats the level with a fresh pattern on a wrong answer", () => {
    const initial = createMatrixGame(() => 0);
    const random = vi.fn(() => ALMOST_ONE);

    const next = submitCappedMatrixSelection(
      initial,
      [3, 4, 5],
      MATRIX_GRID_THRESHOLDS,
      random,
    );

    expect(next).toMatchObject({ status: "playing", level: 1, lives: 2 });
    expect(next.pattern).not.toEqual(initial.pattern);
  });

  it("repeats the last playable level with a fresh pattern instead of overflowing", () => {
    const atCap: MatrixGameState = {
      status: "playing",
      level: MATRIX_MAX_LEVEL,
      lives: 2,
      gridSize: 6,
      pattern: Array.from({ length: 36 }, (_, index) => index),
    };

    const next = submitCappedMatrixSelection(
      atCap,
      atCap.pattern,
      MATRIX_GRID_THRESHOLDS,
      () => 0.5,
    );

    expect(next).toEqual({
      status: "playing",
      level: MATRIX_MAX_LEVEL,
      lives: 2,
      gridSize: 6,
      pattern: Array.from({ length: 36 }, (_, index) => index),
    });
    expect(next.pattern).not.toBe(atCap.pattern);
  });

  it("still loses a life on a wrong answer at the cap", () => {
    const atCap: MatrixGameState = {
      status: "playing",
      level: MATRIX_MAX_LEVEL,
      lives: 2,
      gridSize: 6,
      pattern: Array.from({ length: 36 }, (_, index) => index),
    };

    const next = submitCappedMatrixSelection(
      atCap,
      [0, 1, 35],
      MATRIX_GRID_THRESHOLDS,
      () => ALMOST_ONE,
    );

    expect(next).toMatchObject({
      status: "playing",
      level: MATRIX_MAX_LEVEL,
      lives: 1,
    });
  });

  it("ignores submissions after game over without consuming RNG", () => {
    const terminal: MatrixGameState = {
      status: "game_over",
      level: 4,
      lives: 0,
      gridSize: 4,
      pattern: [],
    };
    const random = vi.fn(() => 0.5);

    expect(
      submitCappedMatrixSelection(terminal, [0, 1, 2], MATRIX_GRID_THRESHOLDS, random),
    ).toBe(terminal);
    expect(random).not.toHaveBeenCalled();
  });
});

describe("matrix best level", () => {
  it("records the first reached level", () => {
    expect(updateMatrixBestLevel(0, 1)).toBe(1);
  });

  it("raises a lower best to the highest level reached", () => {
    expect(updateMatrixBestLevel(3, 6)).toBe(6);
  });

  it("never lowers an existing best", () => {
    expect(updateMatrixBestLevel(8, 4)).toBe(8);
    expect(updateMatrixBestLevel(8, 8)).toBe(8);
  });

  it.each([
    [-1, 1],
    [1.5, 2],
    [0, 0],
    [0, -2],
    [0, 1.5],
  ])("rejects invalid best-level inputs %i and %i", (best, reached) => {
    expect(() => updateMatrixBestLevel(best, reached)).toThrow(RangeError);
  });
});
