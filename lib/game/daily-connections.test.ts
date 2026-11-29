import { describe, expect, it } from "vitest";

import {
  canSubmitDailyGuess,
  DAILY_SELECTION_SIZE,
  deselectAll,
  isUniformDailyRow,
  isValidDailyDraftFacts,
  isValidDailyFinishFacts,
  MAX_DAILY_MISTAKES,
  restoreDailyAttempt,
  startDailyAttempt,
  submitDailyGuess,
  toggleDailySelection,
  type DailyGameState,
} from "./daily-connections";
import { createTestPuzzle } from "./test-fixtures";

const PUZZLE_DATE = "2026-11-22";

function createGame(): DailyGameState {
  return startDailyAttempt(createTestPuzzle(), PUZZLE_DATE);
}

function selectWords(state: DailyGameState, words: readonly string[]): DailyGameState {
  return words.reduce(
    (nextState, word) => toggleDailySelection(nextState, word),
    state,
  );
}

function submitWords(state: DailyGameState, words: readonly string[]): DailyGameState {
  return submitDailyGuess(selectWords(state, words));
}

function winGame(state: DailyGameState): DailyGameState {
  return state.puzzle.groups.reduce(
    (nextState, group) => submitWords(nextState, group.words),
    state,
  );
}

function loseGame(state: DailyGameState): DailyGameState {
  const activeGroups = state.puzzle.groups.filter((group) =>
    state.remainingWords.includes(group.words[0]!),
  );
  const [first, second, third] = activeGroups;
  const wrongGuess = [
    first!.words[0]!,
    first!.words[1]!,
    second!.words[0]!,
    third!.words[0]!,
  ];

  let nextState = state;
  for (let attempt = 0; attempt < MAX_DAILY_MISTAKES; attempt += 1) {
    nextState = submitWords(nextState, wrongGuess);
  }

  return nextState;
}

describe("startDailyAttempt", () => {
  it("creates a fresh in-progress board from all four groups", () => {
    const puzzle = createTestPuzzle();

    const state = startDailyAttempt(puzzle, PUZZLE_DATE);

    expect(state).toEqual({
      puzzle,
      puzzleDate: PUZZLE_DATE,
      status: "in_progress",
      remainingWords: puzzle.groups.flatMap((group) => group.words),
      selectedWords: [],
      revealedGroups: [],
      guesses: [],
      mistakes: 0,
      oneAway: false,
    });
    expect(state.remainingWords).toHaveLength(16);
  });

  it("resumes an existing same-day attempt without resetting progress", () => {
    const state = createGame();
    const inProgress = submitWords(state, [
      state.puzzle.groups[0]!.words[0]!,
      state.puzzle.groups[0]!.words[1]!,
      state.puzzle.groups[1]!.words[0]!,
      state.puzzle.groups[1]!.words[1]!,
    ]);

    expect(startDailyAttempt(createTestPuzzle(), PUZZLE_DATE, inProgress)).toBe(
      inProgress,
    );
    expect(inProgress.mistakes).toBe(1);
  });

  it("does not create a duplicate attempt after a same-day terminal result", () => {
    const won = winGame(createGame());
    const lost = loseGame(createGame());

    expect(startDailyAttempt(createTestPuzzle(), PUZZLE_DATE, won)).toBe(won);
    expect(startDailyAttempt(createTestPuzzle(), PUZZLE_DATE, lost)).toBe(lost);
  });

  it("starts cleanly for a different Riyadh date", () => {
    const previous = winGame(createGame());
    const puzzle = createTestPuzzle();

    const next = startDailyAttempt(puzzle, "2026-11-23", previous);

    expect(next).not.toBe(previous);
    expect(next.puzzleDate).toBe("2026-11-23");
    expect(next.status).toBe("in_progress");
    expect(next.remainingWords).toHaveLength(16);
    expect(next.guesses).toEqual([]);
    expect(next.mistakes).toBe(0);
  });
});

describe("toggleDailySelection", () => {
  it("toggles words on and off without mutating the previous state", () => {
    const initial = createGame();
    const [firstWord, secondWord] = initial.puzzle.groups[0]!.words;

    const selected = toggleDailySelection(initial, firstWord!);
    const bothSelected = toggleDailySelection(selected, secondWord!);
    const deselected = toggleDailySelection(bothSelected, firstWord!);

    expect(initial.selectedWords).toEqual([]);
    expect(selected.selectedWords).toEqual([firstWord]);
    expect(bothSelected.selectedWords).toEqual([firstWord, secondWord]);
    expect(deselected.selectedWords).toEqual([secondWord]);
    expect(bothSelected.selectedWords).not.toBe(deselected.selectedWords);
  });

  it("allows four selections and ignores a fifth", () => {
    const initial = createGame();
    const words = initial.puzzle.groups.flatMap((group) => group.words);
    const selected = selectWords(initial, words.slice(0, DAILY_SELECTION_SIZE));
    const beforeFifth = selected.selectedWords;

    const afterFifth = toggleDailySelection(selected, words[4]!);

    expect(selected.selectedWords).toHaveLength(4);
    expect(afterFifth).toBe(selected);
    expect(afterFifth.selectedWords).toBe(beforeFifth);
    expect(afterFifth.selectedWords).toEqual(words.slice(0, 4));
  });

  it("allows a different word after making room by deselecting", () => {
    const initial = createGame();
    const words = initial.puzzle.groups.flatMap((group) => group.words);
    const selected = selectWords(initial, words.slice(0, 4));
    const deselected = toggleDailySelection(selected, words[0]!);

    const replacement = toggleDailySelection(deselected, words[4]!);

    expect(replacement.selectedWords).toEqual([words[1], words[2], words[3], words[4]]);
  });

  it("ignores words that are not on the active board", () => {
    const state = createGame();

    expect(toggleDailySelection(state, "كلمة غير موجودة")).toBe(state);
  });

  it("does not select a word removed with a solved group", () => {
    const initial = createGame();
    const solvedGroup = initial.puzzle.groups[0]!;
    const solved = submitWords(initial, solvedGroup.words);

    expect(toggleDailySelection(solved, solvedGroup.words[0]!)).toBe(solved);
  });

  it("clears the previous one-away indicator on a valid selection change", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;
    const oneAway = submitWords(initial, [
      first!.words[0]!,
      first!.words[1]!,
      first!.words[2]!,
      second!.words[0]!,
    ]);
    expect(oneAway.oneAway).toBe(true);

    const changed = toggleDailySelection(oneAway, first!.words[0]!);

    expect(changed.oneAway).toBe(false);
    expect(changed.selectedWords).toEqual([first!.words[0]!]);
  });
});

describe("deselectAll", () => {
  it("leaves an empty selection unchanged", () => {
    const state = createGame();

    expect(deselectAll(state)).toBe(state);
  });

  it("clears a partial selection without changing board progress", () => {
    const initial = createGame();
    const selected = selectWords(initial, initial.remainingWords.slice(0, 2));

    const cleared = deselectAll(selected);

    expect(cleared.selectedWords).toEqual([]);
    expect(cleared.remainingWords).toBe(selected.remainingWords);
    expect(cleared.revealedGroups).toBe(selected.revealedGroups);
    expect(cleared.guesses).toBe(selected.guesses);
    expect(cleared.mistakes).toBe(selected.mistakes);
    expect(cleared.status).toBe(selected.status);
  });

  it("clears a full selection and its one-away hint", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;
    const oneAway = submitWords(initial, [
      first!.words[0]!,
      first!.words[1]!,
      first!.words[2]!,
      second!.words[0]!,
    ]);
    const selected = selectWords(oneAway, oneAway.remainingWords.slice(0, 4));

    expect(selected.selectedWords).toHaveLength(DAILY_SELECTION_SIZE);

    const cleared = deselectAll(selected);

    expect(cleared.selectedWords).toEqual([]);
    expect(cleared.oneAway).toBe(false);
    expect(cleared.mistakes).toBe(oneAway.mistakes);
    expect(cleared.guesses).toEqual(oneAway.guesses);
  });

  it("does not change a terminal game", () => {
    const won = winGame(createGame());

    expect(deselectAll(won)).toBe(won);
  });
});

describe("submission validation", () => {
  it.each([0, 1, 2, 3])(
    "rejects an incomplete selection of %i words",
    (selectionSize) => {
      const initial = createGame();
      const words = initial.remainingWords.slice(0, selectionSize);
      const selected = selectWords(initial, words);

      expect(canSubmitDailyGuess(selected)).toBe(false);
      expect(submitDailyGuess(selected)).toBe(selected);
      expect(selected.guesses).toEqual([]);
      expect(selected.mistakes).toBe(0);
    },
  );

  it("rejects duplicate words in a restored malformed selection", () => {
    const initial = createGame();
    const word = initial.remainingWords[0]!;
    const malformed: DailyGameState = {
      ...initial,
      selectedWords: [word, word, word, word],
    };

    expect(canSubmitDailyGuess(malformed)).toBe(false);
    expect(submitDailyGuess(malformed)).toBe(malformed);
  });

  it("rejects selected words that are absent from the active board", () => {
    const initial = createGame();
    const malformed: DailyGameState = {
      ...initial,
      selectedWords: [...initial.remainingWords.slice(0, 3), "كلمة غير موجودة"],
    };

    expect(canSubmitDailyGuess(malformed)).toBe(false);
    expect(submitDailyGuess(malformed)).toBe(malformed);
    expect(malformed.guesses).toEqual([]);
  });

  it("accepts exactly four unique active words", () => {
    const initial = createGame();
    const selected = selectWords(initial, initial.remainingWords.slice(0, 4));

    expect(canSubmitDailyGuess(selected)).toBe(true);
  });
});

describe("correct submissions", () => {
  it("reveals and removes the matching group while preserving mistakes", () => {
    const initial = createGame();
    const group = initial.puzzle.groups[0]!;
    const selected = selectWords(initial, group.words);
    const previousRemaining = selected.remainingWords;

    const result = submitDailyGuess(selected);

    expect(result.status).toBe("in_progress");
    expect(result.revealedGroups).toEqual([group]);
    expect(result.remainingWords).toHaveLength(12);
    expect(result.remainingWords).not.toBe(previousRemaining);
    expect(result.remainingWords).toEqual(
      initial.remainingWords.filter((word) => !group.words.includes(word)),
    );
    expect(result.selectedWords).toEqual([]);
    expect(result.mistakes).toBe(0);
    expect(result.guesses).toEqual([[1, 1, 1, 1]]);
    expect(result.oneAway).toBe(false);
    expect(selected.remainingWords).toHaveLength(16);
    expect(selected.revealedGroups).toEqual([]);
    expect(selected.guesses).toEqual([]);
  });

  it("wins immediately when the fourth group is removed", () => {
    const initial = createGame();

    const result = winGame(initial);

    expect(result.status).toBe("won");
    expect(result.remainingWords).toEqual([]);
    expect(result.revealedGroups).toEqual(initial.puzzle.groups);
    expect(result.selectedWords).toEqual([]);
    expect(result.mistakes).toBe(0);
    expect(result.guesses).toEqual([
      [1, 1, 1, 1],
      [2, 2, 2, 2],
      [3, 3, 3, 3],
      [4, 4, 4, 4],
    ]);
    expect(initial.remainingWords).toHaveLength(16);
  });

  it("can win after three mistakes without counting a fourth", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;
    const wrongGuess = [
      first!.words[0]!,
      first!.words[1]!,
      second!.words[0]!,
      second!.words[1]!,
    ];
    let state = initial;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      state = submitWords(state, wrongGuess);
    }

    const result = winGame(state);

    expect(result.status).toBe("won");
    expect(result.mistakes).toBe(3);
    expect(result.guesses).toHaveLength(7);
  });
});

describe("wrong submissions and one-away", () => {
  it("adds one mistake, records tile difficulties in selection order, and keeps the board", () => {
    const initial = createGame();
    const [first, second, third, fourth] = initial.puzzle.groups;
    const selectedWords = [
      third!.words[0]!,
      first!.words[0]!,
      second!.words[0]!,
      fourth!.words[0]!,
    ];

    const result = submitWords(initial, selectedWords);

    expect(result.status).toBe("in_progress");
    expect(result.mistakes).toBe(1);
    expect(result.guesses).toEqual([[3, 1, 2, 4]]);
    expect(result.selectedWords).toEqual([]);
    expect(result.remainingWords).toBe(initial.remainingWords);
    expect(result.revealedGroups).toEqual([]);
    expect(result.oneAway).toBe(false);
    expect(initial.mistakes).toBe(0);
    expect(initial.guesses).toEqual([]);
  });

  it("sets one-away only when exactly three tiles share a group", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;

    const result = submitWords(initial, [
      first!.words[0]!,
      first!.words[1]!,
      first!.words[2]!,
      second!.words[0]!,
    ]);

    expect(result.oneAway).toBe(true);
    expect(result.mistakes).toBe(1);
    expect(result.guesses).toEqual([[1, 1, 1, 2]]);
  });

  it("does not report one-away for a two-plus-two split", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;

    const result = submitWords(initial, [
      first!.words[0]!,
      first!.words[1]!,
      second!.words[0]!,
      second!.words[1]!,
    ]);

    expect(result.oneAway).toBe(false);
  });

  it("does not report one-away for four different groups", () => {
    const initial = createGame();
    const selectedWords = initial.puzzle.groups.map((group) => group.words[0]!);

    const result = submitWords(initial, selectedWords);

    expect(result.oneAway).toBe(false);
  });

  it("counts repeated wrong guesses as separate mistakes", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;
    const wrongGuess = [
      first!.words[0]!,
      first!.words[1]!,
      second!.words[0]!,
      second!.words[1]!,
    ];

    const firstResult = submitWords(initial, wrongGuess);
    const secondResult = submitWords(firstResult, wrongGuess);

    expect(secondResult.mistakes).toBe(2);
    expect(secondResult.guesses).toEqual([
      [1, 1, 2, 2],
      [1, 1, 2, 2],
    ]);
  });
});

describe("terminal states", () => {
  it("loses on exactly the fourth mistake and reveals every solution", () => {
    const initial = createGame();
    const [first, second] = initial.puzzle.groups;
    const wrongGuess = [
      first!.words[0]!,
      first!.words[1]!,
      second!.words[0]!,
      second!.words[1]!,
    ];
    let state = initial;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      state = submitWords(state, wrongGuess);
    }
    expect(state.status).toBe("in_progress");
    expect(state.revealedGroups).toEqual([]);

    const result = submitWords(state, wrongGuess);

    expect(result.status).toBe("lost");
    expect(result.mistakes).toBe(MAX_DAILY_MISTAKES);
    expect(result.guesses).toHaveLength(4);
    expect(result.revealedGroups).toEqual(initial.puzzle.groups);
    expect(result.selectedWords).toEqual([]);
    expect(result.remainingWords).toEqual(initial.remainingWords);
  });

  it("reveals solved and unsolved groups in original puzzle order on failure", () => {
    const initial = createGame();
    const solved = submitWords(initial, initial.puzzle.groups[0]!.words);

    const result = loseGame(solved);

    expect(result.status).toBe("lost");
    expect(result.revealedGroups).toEqual(initial.puzzle.groups);
    expect(result.revealedGroups.map((group) => group.difficulty)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(result.remainingWords).toHaveLength(12);
  });

  it("ignores selection and duplicate submissions after winning", () => {
    const won = winGame(createGame());

    expect(canSubmitDailyGuess(won)).toBe(false);
    expect(toggleDailySelection(won, won.puzzle.groups[0]!.words[0]!)).toBe(won);
    expect(submitDailyGuess(won)).toBe(won);
    expect(won.guesses).toHaveLength(4);
  });

  it("ignores selection and duplicate submissions after losing", () => {
    const lost = loseGame(createGame());
    const guesses = lost.guesses;

    expect(canSubmitDailyGuess(lost)).toBe(false);
    expect(toggleDailySelection(lost, lost.remainingWords[0]!)).toBe(lost);
    expect(submitDailyGuess(lost)).toBe(lost);
    expect(lost.guesses).toBe(guesses);
    expect(lost.mistakes).toBe(MAX_DAILY_MISTAKES);
  });
});

describe("restoreDailyAttempt", () => {
  it("rebuilds a fresh-equivalent attempt from an empty record", () => {
    const restored = restoreDailyAttempt(createTestPuzzle(), PUZZLE_DATE, {
      guesses: [],
      mistakes: 0,
    });

    expect(restored.status).toBe("in_progress");
    expect(restored.remainingWords).toHaveLength(16);
    expect(restored.revealedGroups).toHaveLength(0);
    expect(restored.selectedWords).toHaveLength(0);
    expect(restored.mistakes).toBe(0);
    expect(restored.oneAway).toBe(false);
    expect(startDailyAttempt(createTestPuzzle(), PUZZLE_DATE, restored)).toBe(restored);
  });

  it("restores revealed groups from correct rows and keeps wrong ones", () => {
    const puzzle = createTestPuzzle();
    const restored = restoreDailyAttempt(puzzle, PUZZLE_DATE, {
      guesses: [
        [1, 1, 1, 1],
        [2, 2, 2, 1],
      ],
      mistakes: 1,
    });

    expect(restored.revealedGroups).toEqual([puzzle.groups[0]]);
    expect(restored.remainingWords).toHaveLength(12);
    expect(restored.remainingWords).not.toContain("شمس");
    expect(restored.mistakes).toBe(1);
    expect(restored.guesses).toHaveLength(2);
  });

  it("reveals groups in submission order across interleaved wrong rows", () => {
    const puzzle = createTestPuzzle();
    const restored = restoreDailyAttempt(puzzle, PUZZLE_DATE, {
      guesses: [
        [3, 3, 3, 3],
        [1, 1, 1, 2],
        [4, 4, 4, 4],
      ],
      mistakes: 2,
    });

    expect(restored.revealedGroups).toEqual([puzzle.groups[2], puzzle.groups[3]]);
    expect(restored.remainingWords).toHaveLength(8);
  });

  it("never reveals the same group twice from duplicate rows", () => {
    const puzzle = createTestPuzzle();
    const restored = restoreDailyAttempt(puzzle, PUZZLE_DATE, {
      guesses: [
        [1, 1, 1, 1],
        [1, 1, 1, 1],
      ],
      mistakes: 0,
    });

    expect(restored.revealedGroups).toEqual([puzzle.groups[0]]);
    expect(restored.remainingWords).toHaveLength(12);
  });

  it("restores an attempt whose every group was solved but not finished", () => {
    const puzzle = createTestPuzzle();
    const restored = restoreDailyAttempt(puzzle, PUZZLE_DATE, {
      guesses: [
        [1, 1, 1, 1],
        [2, 2, 2, 2],
        [3, 3, 3, 3],
        [4, 4, 4, 4],
      ],
      mistakes: 0,
    });

    expect(restored.revealedGroups).toHaveLength(4);
    expect(restored.remainingWords).toHaveLength(0);
  });
});

describe("daily record consistency", () => {
  const WIN_GUESSES = [
    [1, 1, 1, 1],
    [2, 2, 2, 2],
    [3, 3, 3, 3],
    [4, 4, 4, 4],
  ] as const;

  it("treats a uniform row as a correct group submission", () => {
    expect(isUniformDailyRow([1, 1, 1, 1])).toBe(true);
    expect(isUniformDailyRow([1, 1, 1, 2])).toBe(false);
    expect(isUniformDailyRow([2, 2, 2])).toBe(false);
    expect(isUniformDailyRow([])).toBe(false);
  });

  it("accepts the engine's own won record", () => {
    const won = winGame(createGame());

    expect(won.status).toBe("won");
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: won.mistakes,
        guesses: won.guesses,
      }),
    ).toBe(true);
  });

  it("accepts the engine's own lost record", () => {
    const lost = loseGame(createGame());

    expect(lost.status).toBe("lost");
    expect(
      isValidDailyFinishFacts({
        outcome: "loss",
        mistakes: lost.mistakes,
        guesses: lost.guesses,
      }),
    ).toBe(true);
  });

  it("requires every non-uniform row to be a counted mistake", () => {
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: 0,
        guesses: [...WIN_GUESSES, [1, 1, 1, 2]],
      }),
    ).toBe(false);
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: 1,
        guesses: [...WIN_GUESSES, [1, 1, 1, 2]],
      }),
    ).toBe(true);
  });

  it("requires a win to solve all four groups before the fourth mistake", () => {
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: 0,
        guesses: WIN_GUESSES.slice(0, 3).map((row) => [...row]),
      }),
    ).toBe(false);
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: 4,
        guesses: [...WIN_GUESSES, [1, 2, 3, 4]],
      }),
    ).toBe(false);
  });

  it("requires a loss to spend all four mistakes without the fourth solve", () => {
    expect(
      isValidDailyFinishFacts({
        outcome: "loss",
        mistakes: 4,
        guesses: [
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
        ],
      }),
    ).toBe(true);
    expect(
      isValidDailyFinishFacts({
        outcome: "loss",
        mistakes: 3,
        guesses: [
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
        ],
      }),
    ).toBe(false);
    expect(
      isValidDailyFinishFacts({
        outcome: "loss",
        mistakes: 4,
        guesses: WIN_GUESSES.map((row) => [...row]),
      }),
    ).toBe(false);
  });

  it("rejects the same group solved twice", () => {
    expect(
      isValidDailyFinishFacts({
        outcome: "win",
        mistakes: 0,
        guesses: [
          [1, 1, 1, 1],
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
        ],
      }),
    ).toBe(false);
  });

  it("accepts engine-produced in-progress facts as a draft", () => {
    const midGame = submitWords(createGame(), ["شمس", "قمر", "نجم", "بحر"]);

    expect(midGame.status).toBe("in_progress");
    expect(
      isValidDailyDraftFacts({
        mistakes: midGame.mistakes,
        guesses: midGame.guesses,
      }),
    ).toBe(true);
  });

  it("accepts an empty draft for a freshly started attempt", () => {
    expect(isValidDailyDraftFacts({ mistakes: 0, guesses: [] })).toBe(true);
  });

  it("never accepts a draft that already holds a game-over state", () => {
    // Four mistakes is the loss boundary — terminal guesses go to finish.
    expect(
      isValidDailyDraftFacts({
        mistakes: 4,
        guesses: [
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
          [1, 1, 1, 2],
        ],
      }),
    ).toBe(false);
    // Four uniform rows is a solved board — terminal for the same reason.
    expect(
      isValidDailyDraftFacts({
        mistakes: 0,
        guesses: WIN_GUESSES.map((row) => [...row]),
      }),
    ).toBe(false);
  });
});
