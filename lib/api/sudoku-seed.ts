import "server-only";

import { createHmac } from "node:crypto";

import { getGameSigningSecret } from "@/lib/api/game-signing-secret";
import { createSeededRandom } from "@/lib/game/daily-bundle";
import type { SudokuSize } from "@/lib/game/sudoku";
import {
  generateUniqueSudoku,
  type GeneratedSudoku,
} from "@/lib/game/sudoku-generator";

const SUDOKU_SEED_DOMAIN = "madarik-sudoku-seed-v1";
const SUDOKU_SEED_HEX_PATTERN = /^[0-9a-f]{32}$/;

/**
 * Derives an unpredictable, server-reproducible 128-bit seed from a Sudoku
 * challenge nonce and grid size so finished puzzles can be shared as exact
 * friend duels without exposing the seed during play.
 */
export function deriveSudokuSeedFromNonce(nonce: string, size: SudokuSize): string {
  return createHmac("sha256", getGameSigningSecret())
    .update(`${SUDOKU_SEED_DOMAIN}:${size}:${nonce}`)
    .digest("hex")
    .slice(0, 32);
}

export function formatSudokuDuelRef(size: SudokuSize, seed: string): string {
  if (!SUDOKU_SEED_HEX_PATTERN.test(seed)) {
    throw new RangeError(
      "Sudoku duel seed must be a 32-character lowercase hex string.",
    );
  }
  return `${size}:${seed}`;
}

export function parseSudokuDuelRef(
  value: string,
): { readonly size: SudokuSize; readonly seed: string } | null {
  const parts = value.trim().split(":");
  if (parts.length !== 2) {
    return null;
  }
  const [rawSize, seed] = parts;
  if (
    (rawSize !== "4" && rawSize !== "6" && rawSize !== "9") ||
    !seed ||
    !SUDOKU_SEED_HEX_PATTERN.test(seed)
  ) {
    return null;
  }
  return {
    size: Number(rawSize) as SudokuSize,
    seed,
  };
}

export function generateSeededSudoku(size: SudokuSize, seed: string): GeneratedSudoku {
  return generateUniqueSudoku(
    size,
    undefined,
    createSeededRandom(`sudoku:${size}:${seed}`),
  );
}
