export const MATRIX_REVEAL_DURATION_MS = 2_000;
export const MATRIX_STARTING_LIVES = 3;

/**
 * Founder-approved grid policy (2026-11-26): the grid grows at levels 4, 9
 * and 14, giving every size an even run (3×3: L1–3, 4×4: L4–8, 5×5: L9–13,
 * 6×6: L14+) while each new grid starts roughly 37–44% lit. PRD §5.2
 * deliberately leaves these numbers open; they are a product decision, not
 * something derived.
 */
export const MATRIX_GRID_THRESHOLDS: MatrixGridThresholds = {
  fourByFourStartLevel: 4,
  fiveByFiveStartLevel: 9,
  sixBySixStartLevel: 14,
};

/**
 * The last playable level under MATRIX_GRID_THRESHOLDS: on the 6×6 grid,
 * litCount = level + 2 must stay within 36 tiles. Every growth threshold
 * precedes the previous grid's overflow boundary (4 ≤ 7, 9 ≤ 14, 14 ≤ 23),
 * so the ascent ends exactly at 34 and level 35 is unreachable.
 */
export const MATRIX_MAX_LEVEL = 34;

export type MatrixGridSize = 3 | 4 | 5 | 6;
export type MatrixRandom = () => number;
export type MatrixGameStatus = "playing" | "game_over";

/**
 * PRD §5.2 specifies the grid sequence but not its numeric level thresholds.
 * Callers must make that product decision explicit; there is no default.
 */
export interface MatrixGridThresholds {
  readonly fourByFourStartLevel: number;
  readonly fiveByFiveStartLevel: number;
  readonly sixBySixStartLevel: number;
}

export interface MatrixLevelConfig {
  readonly level: number;
  readonly gridSize: MatrixGridSize;
  readonly tileCount: number;
  readonly litCount: number;
}

export interface MatrixGameState {
  readonly status: MatrixGameStatus;
  readonly level: number;
  readonly lives: number;
  readonly gridSize: MatrixGridSize;
  readonly pattern: readonly number[];
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive integer.`);
  }
}

function assertGridThresholds(thresholds: MatrixGridThresholds): void {
  const { fourByFourStartLevel, fiveByFiveStartLevel, sixBySixStartLevel } = thresholds;

  assertPositiveInteger(fourByFourStartLevel, "4x4 start level");
  assertPositiveInteger(fiveByFiveStartLevel, "5x5 start level");
  assertPositiveInteger(sixBySixStartLevel, "6x6 start level");

  if (
    fourByFourStartLevel <= 1 ||
    fourByFourStartLevel >= fiveByFiveStartLevel ||
    fiveByFiveStartLevel >= sixBySixStartLevel
  ) {
    throw new RangeError(
      "Matrix grid thresholds must be increasing and start after level 1.",
    );
  }
}

/** Returns the board for a level under the caller's explicit grid policy. */
export function getMatrixLevelConfig(
  level: number,
  thresholds: MatrixGridThresholds,
): MatrixLevelConfig {
  assertPositiveInteger(level, "Matrix level");
  assertGridThresholds(thresholds);

  const gridSize: MatrixGridSize =
    level >= thresholds.sixBySixStartLevel
      ? 6
      : level >= thresholds.fiveByFiveStartLevel
        ? 5
        : level >= thresholds.fourByFourStartLevel
          ? 4
          : 3;
  const tileCount = gridSize * gridSize;
  const litCount = level + 2;

  // The PRD defines neither a level cap nor overflow behavior. Never silently
  // cap the pattern, enlarge the grid, or end the game when +1 tile no longer fits.
  if (litCount > tileCount) {
    throw new RangeError(
      `Matrix level ${level} requires ${litCount} lit tiles, but its ${gridSize}x${gridSize} grid only has ${tileCount}.`,
    );
  }

  return { level, gridSize, tileCount, litCount };
}

/**
 * Generates unique, zero-based tile indices with a partial Fisher-Yates
 * shuffle. Sorting the result makes patterns stable without changing their
 * set semantics. The RNG must behave like Math.random: 0 <= value < 1.
 */
export function generateMatrixPattern(
  { tileCount, litCount }: Pick<MatrixLevelConfig, "tileCount" | "litCount">,
  random: MatrixRandom = Math.random,
): number[] {
  assertPositiveInteger(tileCount, "Matrix tile count");
  assertPositiveInteger(litCount, "Matrix lit tile count");

  if (litCount > tileCount) {
    throw new RangeError("Matrix pattern cannot have more lit tiles than tiles.");
  }

  const indices = Array.from({ length: tileCount }, (_, index) => index);

  for (let selected = 0; selected < litCount; selected += 1) {
    const value = random();

    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new RangeError("Matrix RNG must return a finite value in [0, 1).");
    }

    const target = selected + Math.floor(value * (tileCount - selected));
    [indices[selected], indices[target]] = [indices[target]!, indices[selected]!];
  }

  return indices.slice(0, litCount).sort((a, b) => a - b);
}

export function createMatrixGame(random: MatrixRandom = Math.random): MatrixGameState {
  return {
    status: "playing",
    level: 1,
    lives: MATRIX_STARTING_LIVES,
    gridSize: 3,
    pattern: generateMatrixPattern({ tileCount: 9, litCount: 3 }, random),
  };
}

/** A correct answer selects exactly the same set of unique indices. */
export function isMatrixPatternMatch(
  pattern: readonly number[],
  selection: readonly number[],
): boolean {
  if (pattern.length !== selection.length) {
    return false;
  }

  const expected = new Set(pattern);
  const selected = new Set(selection);

  return (
    expected.size === pattern.length &&
    selected.size === selection.length &&
    selection.every((index) => expected.has(index))
  );
}

/**
 * Resolves one complete selection. Correct answers advance one level. Wrong
 * answers repeat the level with a fresh pattern while a life remains.
 */
export function submitMatrixSelection(
  state: MatrixGameState,
  selection: readonly number[],
  thresholds: MatrixGridThresholds,
  random: MatrixRandom = Math.random,
): MatrixGameState {
  if (state.status === "game_over") {
    return state;
  }

  if (isMatrixPatternMatch(state.pattern, selection)) {
    const nextConfig = getMatrixLevelConfig(state.level + 1, thresholds);

    return {
      status: "playing",
      level: nextConfig.level,
      lives: state.lives,
      gridSize: nextConfig.gridSize,
      pattern: generateMatrixPattern(nextConfig, random),
    };
  }

  const lives = Math.max(0, state.lives - 1);

  if (lives === 0) {
    return {
      status: "game_over",
      level: state.level,
      lives,
      gridSize: state.gridSize,
      pattern: [],
    };
  }

  return {
    status: "playing",
    level: state.level,
    lives,
    gridSize: state.gridSize,
    pattern: generateMatrixPattern(
      {
        tileCount: state.gridSize * state.gridSize,
        litCount: state.pattern.length,
      },
      random,
    ),
  };
}

/** Best level is the highest level reached, not the highest level completed. */
export function updateMatrixBestLevel(
  currentBest: number,
  highestLevelReached: number,
): number {
  if (!Number.isInteger(currentBest) || currentBest < 0) {
    throw new RangeError("Current matrix best level must be a non-negative integer.");
  }
  assertPositiveInteger(highestLevelReached, "Highest matrix level reached");

  return Math.max(currentBest, highestLevelReached);
}

/**
 * The UI-facing submission: identical to submitMatrixSelection except that a
 * correct answer at the last playable level repeats it with a fresh pattern
 * instead of overflowing the 6×6 grid's capacity (which throws).
 */
export function submitCappedMatrixSelection(
  state: MatrixGameState,
  selection: readonly number[],
  thresholds: MatrixGridThresholds,
  random: MatrixRandom = Math.random,
): MatrixGameState {
  if (
    state.status === "playing" &&
    state.level >= MATRIX_MAX_LEVEL &&
    isMatrixPatternMatch(state.pattern, selection)
  ) {
    return {
      ...state,
      pattern: generateMatrixPattern(
        getMatrixLevelConfig(state.level, thresholds),
        random,
      ),
    };
  }

  return submitMatrixSelection(state, selection, thresholds, random);
}
