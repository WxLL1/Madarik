import { describe, expect, it } from "vitest";

import { normalizeArabic } from "../../lib/game/normalize";
import type { Difficulty } from "../../lib/game/schemas";
import { getBankGroupsByDifficulty, WORD_CONNECTIONS_GROUP_BANK } from "./bank";
import { readExistingDrafts } from "./generation";
import { createPuzzleValidationReport, getNormalizedPuzzleWords } from "./validation";

const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3, 4];

describe("WORD_CONNECTIONS_GROUP_BANK", () => {
  it("contains balanced, well-formed MSA groups across all four difficulty tiers", () => {
    for (const difficulty of DIFFICULTIES) {
      const groups = getBankGroupsByDifficulty(difficulty);
      expect(groups.length).toBeGreaterThanOrEqual(25);
    }

    const seenLabels = new Set<string>();
    const seenWords = new Map<string, string>();
    const internalCollisions: string[] = [];

    for (const entry of WORD_CONNECTIONS_GROUP_BANK) {
      expect(entry.domain.trim().length).toBeGreaterThan(0);
      expect(entry.label.trim().length).toBeGreaterThan(0);
      expect(entry.words).toHaveLength(4);
      expect(entry.label).not.toMatch(/[A-Za-z]/);

      const normalizedLabel = normalizeArabic(entry.label);
      expect(seenLabels.has(normalizedLabel), `Duplicate label: ${entry.label}`).toBe(
        false,
      );
      seenLabels.add(normalizedLabel);

      for (const word of entry.words) {
        expect(word.trim().length).toBeGreaterThan(0);
        expect(word).not.toMatch(/[A-Za-z]/);
        expect(word).not.toMatch(/[٠-٩۰-۹]/);
        const normalized = normalizeArabic(word);
        expect(normalized.length).toBeGreaterThan(0);
        const previous = seenWords.get(normalized);
        if (previous) {
          internalCollisions.push(
            `${entry.label}: "${word}" (${normalized}) collides with "${previous}"`,
          );
        } else {
          seenWords.set(normalized, entry.label);
        }
      }
    }

    expect(internalCollisions).toEqual([]);
  });

  it("does not collide with existing puzzle drafts in scripts/puzzles/drafts", async () => {
    const existingDrafts = await readExistingDrafts("scripts/puzzles/drafts");
    const existingWords = new Set(existingDrafts.flatMap(getNormalizedPuzzleWords));

    const collisions: string[] = [];
    for (const entry of WORD_CONNECTIONS_GROUP_BANK) {
      for (const word of entry.words) {
        const normalized = normalizeArabic(word);
        if (existingWords.has(normalized)) {
          collisions.push(`${entry.label}: ${word} (${normalized})`);
        }
      }
    }

    expect(collisions).toEqual([]);
  });

  it("keeps scripts/puzzles/drafts-2027-q1 valid and collision-free against scripts/puzzles/drafts", async () => {
    const baseDrafts = await readExistingDrafts("scripts/puzzles/drafts");
    const q1Drafts = await readExistingDrafts("scripts/puzzles/drafts-2027-q1");

    expect(q1Drafts.length).toBeGreaterThanOrEqual(90);

    const combinedReport = createPuzzleValidationReport([
      ...baseDrafts.map((puzzle) => ({
        filePath: `drafts/${puzzle.id}.json`,
        input: puzzle,
      })),
      ...q1Drafts.map((puzzle) => ({
        filePath: `drafts-2027-q1/${puzzle.id}.json`,
        input: puzzle,
      })),
    ]);

    expect(combinedReport.issues).toEqual([]);
  });
});
