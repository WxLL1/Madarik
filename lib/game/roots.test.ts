import { describe, expect, it } from "vitest";

import { normalizeArabic } from "@/lib/game/normalize";
import {
  createRootsSession,
  pickRootWord,
  ROOTS_DERIVATIONS_PER_STAGE,
  ROOTS_MAX_LIVES,
  ROOTS_STAGES_PER_SESSION,
  ROOTS_WORDS_PER_STAGE,
  selectRootsSessionEntries,
  verifyRootsSubmission,
} from "./roots";
import { ROOTS_BANK } from "./roots-bank";

const FORBIDDEN_LATIN = /[A-Za-z]/;
const FORBIDDEN_INDIC_DIGITS = /[٠-٩۰-۹]/;
const FORBIDDEN_LATIN_PUNCT = /[\u0600-\u06FF][,;?]|[,;?][\u0600-\u06FF]/;

describe("curated MSA trilateral roots bank (ROOTS_BANK)", () => {
  it("contains 24 unique roots evenly split across difficulties 1, 2, and 3", () => {
    expect(ROOTS_BANK).toHaveLength(24);
    expect(ROOTS_BANK.filter((entry) => entry.difficulty === 1)).toHaveLength(8);
    expect(ROOTS_BANK.filter((entry) => entry.difficulty === 2)).toHaveLength(8);
    expect(ROOTS_BANK.filter((entry) => entry.difficulty === 3)).toHaveLength(8);

    const ids = new Set(ROOTS_BANK.map((entry) => entry.id));
    expect(ids.size).toBe(24);

    const rootKeys = new Set(
      ROOTS_BANK.map((entry) => entry.root.map(normalizeArabic).join("-")),
    );
    expect(rootKeys.size).toBe(24);
  });

  it("validates every root word under normalizeArabic with zero collisions or non-MSA text", () => {
    for (const entry of ROOTS_BANK) {
      for (const letter of entry.root) {
        const clean = normalizeArabic(letter);
        expect(clean.length).toBeGreaterThanOrEqual(1);
        expect(clean.length).toBeLessThanOrEqual(2);
      }

      const textsToAudit = [
        entry.meaning,
        ...entry.derivatives.flatMap((d) => [d.word, d.pattern, d.gloss]),
        ...entry.distractors.flatMap((d) => [d.word, d.actualRoot]),
      ];

      for (const text of textsToAudit) {
        expect(text.trim().length).toBeGreaterThan(0);
        expect(FORBIDDEN_LATIN.test(text)).toBe(false);
        expect(FORBIDDEN_INDIC_DIGITS.test(text)).toBe(false);
        expect(FORBIDDEN_LATIN_PUNCT.test(text)).toBe(false);
      }

      const normalizedWords = [
        ...entry.derivatives.map((d) => normalizeArabic(d.word)),
        ...entry.distractors.map((d) => normalizeArabic(d.word)),
      ];
      expect(normalizedWords).toHaveLength(ROOTS_WORDS_PER_STAGE);
      expect(new Set(normalizedWords).size).toBe(ROOTS_WORDS_PER_STAGE);
    }
  });
});

describe("Roots & Derivation pure engine", () => {
  it("plays cleanly across all 3 stages to a win and evaluates server submission identically", () => {
    const entries = selectRootsSessionEntries(() => 0.25);
    expect(entries).toHaveLength(ROOTS_STAGES_PER_SESSION);

    let session = createRootsSession(entries, () => 0.4);
    expect(session.status).toBe("in_progress");
    expect(session.livesRemaining).toBe(ROOTS_MAX_LIVES);

    // Pick 1 distractor in stage 0, then clear all 3 stages!
    const picksPerStage: { puzzleId: number; picks: string[] }[] = [];
    for (let stageIdx = 0; stageIdx < 3; stageIdx += 1) {
      const entry = entries[stageIdx]!;
      const stagePicks: string[] = [];
      if (stageIdx === 0) {
        const badWord = entry.distractors[0].word;
        stagePicks.push(badWord);
        session = pickRootWord(session, badWord);
        expect(session.mistakes).toBe(1);
        expect(session.livesRemaining).toBe(2);
      }
      for (const deriv of entry.derivatives) {
        stagePicks.push(deriv.word);
        session = pickRootWord(session, deriv.word);
      }
      picksPerStage.push({ puzzleId: entry.id, picks: stagePicks });
    }

    expect(session.status).toBe("won");
    expect(session.correctDerivations).toBe(15);
    expect(session.mistakes).toBe(1);

    const verified = verifyRootsSubmission({
      expectedPuzzleIds: entries.map((e) => e.id),
      stages: picksPerStage,
    });
    expect(verified).toEqual({
      outcome: "win",
      stagesPassed: 3,
      correctDerivations: 15,
      mistakes: 1,
      puzzleIds: entries.map((e) => e.id),
    });
  });

  it("ends in a loss after 3 wrong distractor picks and rejects tampered submissions", () => {
    const entries = selectRootsSessionEntries(() => 0.1);
    let session = createRootsSession(entries);

    const badPicks = entries[0].distractors.slice(0, 3).map((d) => d.word);
    for (const word of badPicks) {
      session = pickRootWord(session, word);
    }
    expect(session.status).toBe("lost");
    expect(session.livesRemaining).toBe(0);
    expect(session.completedStages).toHaveLength(1);

    // Extra pick after end is a no-op
    expect(pickRootWord(session, entries[0].derivatives[0].word)).toBe(session);

    expect(
      verifyRootsSubmission({
        expectedPuzzleIds: entries.map((e) => e.id),
        stages: [{ puzzleId: entries[0].id, picks: badPicks }],
      }),
    ).toEqual({
      outcome: "loss",
      stagesPassed: 0,
      correctDerivations: 0,
      mistakes: ROOTS_DERIVATIONS_PER_STAGE - 2,
      puzzleIds: entries.map((e) => e.id),
    });

    // Rejects mismatched puzzleId or duplicate picks
    expect(
      verifyRootsSubmission({
        expectedPuzzleIds: entries.map((e) => e.id),
        stages: [{ puzzleId: entries[1].id, picks: badPicks }],
      }),
    ).toBeNull();

    expect(
      verifyRootsSubmission({
        expectedPuzzleIds: entries.map((e) => e.id),
        stages: [
          {
            puzzleId: entries[0].id,
            picks: [badPicks[0]!, badPicks[0]!, badPicks[1]!],
          },
        ],
      }),
    ).toBeNull();
  });
});
