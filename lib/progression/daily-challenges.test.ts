import { describe, expect, it } from "vitest";

import {
  challengeQualifiesResult,
  GAME_KEYS,
  getDailyChallengeForDate,
  getDailyChallengesForDate,
  type ChallengeResultFacts,
} from "./daily-challenges";

describe("GAME_KEYS", () => {
  it("covers all nine games, separating daily_puzzle and word_connections", () => {
    expect(GAME_KEYS).toEqual([
      "daily_puzzle",
      "word_connections",
      "matrix",
      "sudoku",
      "logic_grid",
      "n_back",
      "reverse_recall",
      "speed_blitz",
      "roots",
    ]);
  });
});

describe("getDailyChallengeForDate", () => {
  it.each([
    ["2026-11-29", "sudoku"],
    ["2026-11-30", "n_back"],
    ["2026-12-01", "matrix"],
    ["2026-12-02", "reverse_recall"],
    ["2026-12-03", "logic_grid"],
    ["2026-12-04", "speed_blitz"],
    ["2026-12-05", "daily_puzzle"],
  ])("rotates %s (Riyadh weekday) to the %s challenge", (date, game) => {
    expect(getDailyChallengeForDate(date).game).toBe(game);
  });

  it("carries the pinned thresholds of PRD §5.9", () => {
    expect(getDailyChallengeForDate("2026-11-30")).toEqual({
      game: "n_back",
      kind: "session_accuracy",
      minAccuracy: 80,
    });
    expect(getDailyChallengeForDate("2026-12-01")).toEqual({
      game: "matrix",
      kind: "best_level",
      minLevel: 3,
    });
    expect(getDailyChallengeForDate("2026-12-02")).toEqual({
      game: "reverse_recall",
      kind: "best_length",
      minLength: 5,
    });
    expect(getDailyChallengeForDate("2026-12-04")).toEqual({
      game: "speed_blitz",
      kind: "score",
      minScore: 30,
    });
  });

  it("rotates deterministically across month and year boundaries", () => {
    expect(getDailyChallengeForDate("2026-12-31").game).toBe("logic_grid");
    expect(getDailyChallengeForDate("2027-01-01").game).toBe("speed_blitz");
  });

  it("rotates deterministically across leap boundaries", () => {
    // 2024-02-28 is a Wednesday, 2024-02-29 a Thursday.
    expect(getDailyChallengeForDate("2024-02-28").game).toBe("reverse_recall");
    expect(getDailyChallengeForDate("2024-02-29").game).toBe("logic_grid");
    expect(getDailyChallengeForDate("2025-02-28").game).toBe("speed_blitz");
  });

  it.each(["", "2026-1-01", "2026-02-29", "2026-01-01T00:00:00Z"])(
    "rejects malformed civil date %s",
    (date) => {
      expect(() => getDailyChallengeForDate(date)).toThrow(RangeError);
    },
  );
});

describe("challengeQualifiesResult", () => {
  const challengeFor = (date: string) => getDailyChallengeForDate(date);

  it("qualifies any sudoku solve on sudoku Sunday", () => {
    const challenge = challengeFor("2026-11-29");

    expect(challengeQualifiesResult(challenge, { game: "sudoku" })).toBe(true);
  });

  it("requires 80% accuracy for the N-Back challenge", () => {
    const challenge = challengeFor("2026-11-30");

    expect(
      challengeQualifiesResult(challenge, {
        game: "n_back",
        accuracy: 79.17,
      }),
    ).toBe(false);
    expect(challengeQualifiesResult(challenge, { game: "n_back", accuracy: 80 })).toBe(
      true,
    );
    expect(challengeQualifiesResult(challenge, { game: "n_back", accuracy: 100 })).toBe(
      true,
    );
    expect(challengeQualifiesResult(challenge, { game: "n_back" })).toBe(false);
  });

  it("requires level 3+ for the matrix challenge", () => {
    const challenge = challengeFor("2026-12-01");

    expect(challengeQualifiesResult(challenge, { game: "matrix", bestLevel: 2 })).toBe(
      false,
    );
    expect(challengeQualifiesResult(challenge, { game: "matrix", bestLevel: 3 })).toBe(
      true,
    );
  });

  it("requires a completed length-5 sequence for the reverse-recall challenge", () => {
    const challenge = challengeFor("2026-12-02");

    expect(
      challengeQualifiesResult(challenge, { game: "reverse_recall", bestLength: 4 }),
    ).toBe(false);
    expect(
      challengeQualifiesResult(challenge, { game: "reverse_recall", bestLength: 5 }),
    ).toBe(true);
  });

  it("qualifies any logic solve on logic Thursday", () => {
    const challenge = challengeFor("2026-12-03");

    expect(challengeQualifiesResult(challenge, { game: "logic_grid" })).toBe(true);
  });

  it("requires a 30-point run for the Speed Blitz challenge", () => {
    const challenge = challengeFor("2026-12-04");

    expect(
      challengeQualifiesResult(challenge, { game: "speed_blitz", score: 29 }),
    ).toBe(false);
    expect(
      challengeQualifiesResult(challenge, { game: "speed_blitz", score: 30 }),
    ).toBe(true);
  });

  it("qualifies a finished daily puzzle win or loss on Saturday", () => {
    const challenge = challengeFor("2026-12-05");

    expect(challengeQualifiesResult(challenge, { game: "daily_puzzle" })).toBe(true);
  });

  it("never qualifies a result of a different game", () => {
    const facts: ChallengeResultFacts = { game: "matrix", bestLevel: 9 };

    for (const date of [
      "2026-11-29",
      "2026-11-30",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]) {
      expect(challengeQualifiesResult(challengeFor(date), facts)).toBe(false);
    }
  });

  it("rejects out-of-range facts instead of quietly qualifying them", () => {
    expect(() =>
      challengeQualifiesResult(challengeFor("2026-11-30"), {
        game: "n_back",
        accuracy: 150,
      }),
    ).toThrow(RangeError);
    expect(() =>
      challengeQualifiesResult(challengeFor("2026-12-04"), {
        game: "speed_blitz",
        score: -1,
      }),
    ).toThrow(RangeError);
    expect(() =>
      challengeQualifiesResult(challengeFor("2026-12-01"), {
        game: "matrix",
        bestLevel: 0,
      }),
    ).toThrow(RangeError);
  });
});

describe("getDailyChallengesForDate (2 daily choices, E5.2)", () => {
  it("returns two distinct game choices every Riyadh weekday including word_connections", () => {
    const gamesSeen = new Set<string>();
    for (const date of [
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]) {
      const choices = getDailyChallengesForDate(date);
      expect(choices).toHaveLength(2);
      expect(choices[0].game).not.toBe(choices[1].game);
      gamesSeen.add(choices[0].game);
      gamesSeen.add(choices[1].game);
    }

    expect(gamesSeen).toEqual(new Set(GAME_KEYS));
  });

  it("qualifies when either daily choice lands and rejects word_connections losses", () => {
    // 2026-11-29 is Sunday -> [sudoku any_solve, word_connections any_solve]
    const sunday = getDailyChallengesForDate("2026-11-29");
    expect(challengeQualifiesResult(sunday, { game: "sudoku" })).toBe(true);
    expect(
      challengeQualifiesResult(sunday, { game: "word_connections", solved: true }),
    ).toBe(true);
    expect(
      challengeQualifiesResult(sunday, { game: "word_connections", solved: false }),
    ).toBe(false);
    expect(challengeQualifiesResult(sunday, { game: "matrix", bestLevel: 8 })).toBe(
      false,
    );

    // 2026-12-05 is Saturday -> [daily_puzzle finish, speed_blitz >= 30]
    const saturday = getDailyChallengesForDate("2026-12-05");
    expect(challengeQualifiesResult(saturday, { game: "daily_puzzle" })).toBe(true);
    expect(challengeQualifiesResult(saturday, { game: "speed_blitz", score: 30 })).toBe(
      true,
    );
    expect(challengeQualifiesResult(saturday, { game: "speed_blitz", score: 29 })).toBe(
      false,
    );
  });
});
