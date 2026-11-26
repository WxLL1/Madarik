import { puzzleSchema, type Puzzle } from "./schemas";

/**
 * Parses a puzzle and enforces the PRD §6 structural and normalized-uniqueness rules.
 * Throws a ZodError with paths to every normalized duplicate found.
 */
export function validatePuzzle(input: unknown): Puzzle {
  return puzzleSchema.parse(input);
}
