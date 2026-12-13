import { describe, expect, it } from "vitest";

import {
  buildFriendDuelShareText,
  buildFriendDuelUrl,
  buildWhatsAppDuelUrl,
  buildXDuelUrl,
  compareDuelResults,
  formatDuelBenchmarkSummary,
  isValidChallengeCode,
} from "@/lib/game/friend-challenge";

describe("friend-challenge pure duel rules", () => {
  it("validates duel codes strictly", () => {
    expect(isValidChallengeCode("ab3k9m2p")).toBe(true);
    expect(isValidChallengeCode("123456")).toBe(true);
    expect(isValidChallengeCode("abc")).toBe(false);
    expect(isValidChallengeCode("abc_def")).toBe(false);
    expect(isValidChallengeCode("AB3K9M2P")).toBe(true);
  });

  it("compares Speed Blitz scores with combo and accuracy tie-breakers", () => {
    const win = compareDuelResults({
      game: "speed_blitz",
      creatorDisplayName: "سارة",
      creatorMetrics: { score: 34, maxCombo: 5, accuracy: 82, correct: 9, wrong: 2 },
      challengerMetrics: {
        score: 42,
        maxCombo: 7,
        accuracy: 90,
        correct: 11,
        wrong: 1,
      },
    });
    expect(win.winner).toBe("challenger");
    expect(win.headline).toBe("تفوّقت في التحدّي!");

    const tieBrokenByCombo = compareDuelResults({
      game: "speed_blitz",
      creatorDisplayName: "سارة",
      creatorMetrics: { score: 34, maxCombo: 6, accuracy: 85, correct: 9, wrong: 2 },
      challengerMetrics: { score: 34, maxCombo: 4, accuracy: 90, correct: 9, wrong: 1 },
    });
    expect(tieBrokenByCombo.winner).toBe("creator");

    const exactTie = compareDuelResults({
      game: "speed_blitz",
      creatorDisplayName: "سارة",
      creatorMetrics: { score: 30, maxCombo: 4, accuracy: 80, correct: 8, wrong: 2 },
      challengerMetrics: { score: 30, maxCombo: 4, accuracy: 80, correct: 8, wrong: 2 },
    });
    expect(exactTie.winner).toBe("tie");
  });

  it("compares Word Connections by outcome, then mistakes, then solve seconds", () => {
    expect(
      compareDuelResults({
        game: "word_connections",
        creatorDisplayName: "عمر",
        creatorMetrics: { outcome: "loss", mistakes: 4, timeMs: 70_000 },
        challengerMetrics: { outcome: "win", mistakes: 3, timeMs: 120_000 },
      }).winner,
    ).toBe("challenger");

    expect(
      compareDuelResults({
        game: "word_connections",
        creatorDisplayName: "عمر",
        creatorMetrics: { outcome: "win", mistakes: 1, timeMs: 90_000 },
        challengerMetrics: { outcome: "win", mistakes: 2, timeMs: 60_000 },
      }).winner,
    ).toBe("creator");

    expect(
      compareDuelResults({
        game: "word_connections",
        creatorDisplayName: "عمر",
        creatorMetrics: { outcome: "win", mistakes: 1, timeMs: 95_000 },
        challengerMetrics: { outcome: "win", mistakes: 1, timeMs: 82_000 },
      }).winner,
    ).toBe("challenger");
  });

  it("compares Sudoku and Logic Grid by solve seconds", () => {
    expect(
      compareDuelResults({
        game: "sudoku",
        creatorDisplayName: "هند",
        creatorMetrics: { size: 4, timeMs: 55_000 },
        challengerMetrics: { size: 4, timeMs: 49_000 },
      }).winner,
    ).toBe("challenger");

    expect(
      compareDuelResults({
        game: "logic_grid",
        creatorDisplayName: "هند",
        creatorMetrics: { size: 3, title: "الحديقة", timeMs: 90_400 },
        challengerMetrics: { size: 3, title: "الحديقة", timeMs: 90_900 },
      }).winner,
    ).toBe("tie");
  });

  it("formats RLM-prefixed share text and WhatsApp/X deep links", () => {
    const benchmark = formatDuelBenchmarkSummary("sudoku", {
      size: 6,
      timeMs: 112_000,
    });
    expect(benchmark).toBe("حلّ شبكة 6×6 خلال 1:52");

    const text = buildFriendDuelShareText({
      code: "ab3k9m2p",
      game: "sudoku",
      creatorDisplayName: "طارق",
      benchmarkSummary: benchmark,
      siteUrl: "https://madarik.app",
    });

    const lines = text.split("\n");
    expect(lines).toHaveLength(4);
    for (const line of lines) {
      expect(line.startsWith("\u200F")).toBe(true);
    }
    expect(text).toContain("https://madarik.app/c/ab3k9m2p?utm_source=duel");
    expect(buildFriendDuelUrl("https://madarik.app", "AB3K9M2P")).toBe(
      "https://madarik.app/c/ab3k9m2p",
    );
    expect(buildWhatsAppDuelUrl(text)).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(buildXDuelUrl(text)).toMatch(/^https:\/\/x\.com\/intent\/tweet\?text=/);
  });
});
