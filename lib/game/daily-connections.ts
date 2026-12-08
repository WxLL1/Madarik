import type { CivilDate } from "./riyadh-date";
import type { Difficulty, Puzzle, PuzzleGroup } from "./schemas";

export const DAILY_SELECTION_SIZE = 4;
export const MAX_DAILY_MISTAKES = 4;

export type DailyGameStatus = "in_progress" | "won" | "lost";

export interface DailyGameState {
  readonly puzzle: Puzzle;
  readonly puzzleDate: CivilDate;
  readonly status: DailyGameStatus;
  readonly remainingWords: readonly string[];
  readonly selectedWords: readonly string[];
  readonly revealedGroups: readonly PuzzleGroup[];
  readonly guesses: readonly (readonly Difficulty[])[];
  readonly mistakes: number;
  readonly oneAway: boolean;
}

/**
 * Starts a new attempt or resumes the existing attempt for the same Riyadh date.
 * The persistence layer must supply that date's saved attempt; returning it
 * unchanged makes same-day starts idempotent, including after a win or loss.
 */
export function startDailyAttempt(
  puzzle: Puzzle,
  puzzleDate: CivilDate,
  existingAttempt?: DailyGameState,
): DailyGameState {
  if (existingAttempt?.puzzleDate === puzzleDate) {
    return existingAttempt;
  }

  return {
    puzzle,
    puzzleDate,
    status: "in_progress",
    remainingWords: puzzle.groups.flatMap((group) => group.words),
    selectedWords: [],
    revealedGroups: [],
    guesses: [],
    mistakes: 0,
    oneAway: false,
  };
}

/** Toggles an active word without ever allowing more than four selections. */
export function toggleDailySelection(
  state: DailyGameState,
  word: string,
): DailyGameState {
  if (state.status !== "in_progress" || !state.remainingWords.includes(word)) {
    return state;
  }

  if (state.selectedWords.includes(word)) {
    return {
      ...state,
      selectedWords: state.selectedWords.filter(
        (selectedWord) => selectedWord !== word,
      ),
      oneAway: false,
    };
  }

  if (state.selectedWords.length >= DAILY_SELECTION_SIZE) {
    return state;
  }

  return {
    ...state,
    selectedWords: [...state.selectedWords, word],
    oneAway: false,
  };
}

/** Clears only the current selection; an empty or terminal board is unchanged. */
export function deselectAll(state: DailyGameState): DailyGameState {
  if (state.status !== "in_progress" || state.selectedWords.length === 0) {
    return state;
  }

  return { ...state, selectedWords: [], oneAway: false };
}

function getSubmittedGroups(state: DailyGameState): PuzzleGroup[] | null {
  if (
    state.status !== "in_progress" ||
    state.selectedWords.length !== DAILY_SELECTION_SIZE ||
    new Set(state.selectedWords).size !== DAILY_SELECTION_SIZE
  ) {
    return null;
  }

  const remainingWords = new Set(state.remainingWords);
  const submittedGroups: PuzzleGroup[] = [];

  for (const word of state.selectedWords) {
    if (!remainingWords.has(word)) {
      return null;
    }

    const group = state.puzzle.groups.find((candidate) =>
      candidate.words.includes(word),
    );
    if (!group) {
      return null;
    }

    submittedGroups.push(group);
  }

  return submittedGroups;
}

export function canSubmitDailyGuess(state: DailyGameState): boolean {
  return getSubmittedGroups(state) !== null;
}

function isOneAway(puzzle: Puzzle, selectedWords: readonly string[]): boolean {
  const selection = new Set(selectedWords);

  return puzzle.groups.some(
    (group) =>
      group.words.filter((word) => selection.has(word)).length ===
      DAILY_SELECTION_SIZE - 1,
  );
}

/**
 * Resolves one four-word guess. Invalid and post-terminal submissions return
 * the original state. Reaching `maxMistakes` (default 4) reveals every group in
 * puzzle order.
 */
export function submitDailyGuess(
  state: DailyGameState,
  maxMistakes = MAX_DAILY_MISTAKES,
): DailyGameState {
  const submittedGroups = getSubmittedGroups(state);
  if (!submittedGroups) {
    return state;
  }

  const firstGroup = submittedGroups[0]!;
  const isCorrect = submittedGroups.every((group) => group === firstGroup);
  const guess = submittedGroups.map((group) => group.difficulty);
  const guesses = [...state.guesses, guess];

  if (isCorrect) {
    const solvedWords = new Set(firstGroup.words);
    const remainingWords = state.remainingWords.filter(
      (word) => !solvedWords.has(word),
    );

    return {
      ...state,
      status: remainingWords.length === 0 ? "won" : "in_progress",
      remainingWords,
      selectedWords: [],
      revealedGroups: [...state.revealedGroups, firstGroup],
      guesses,
      oneAway: false,
    };
  }

  const mistakes = state.mistakes + 1;
  const hasLost = mistakes >= maxMistakes;

  return {
    ...state,
    status: hasLost ? "lost" : "in_progress",
    selectedWords: [],
    revealedGroups: hasLost ? [...state.puzzle.groups] : state.revealedGroups,
    guesses,
    mistakes,
    oneAway: isOneAway(state.puzzle, state.selectedWords),
  };
}

/**
 * True when one guess row is four tiles of a single difficulty — every such
 * row is exactly one group's four words, so it is always a correct submission
 * (PRD §5.1: each difficulty belongs to one hidden group of four).
 */
export function isUniformDailyRow(row: readonly Difficulty[]): boolean {
  const first = row[0];
  return (
    row.length === DAILY_SELECTION_SIZE &&
    first !== undefined &&
    row.every((value) => value === first)
  );
}

/** The finished-record facts the finish route receives (PRD §5.1). */
export interface DailyFinishFacts {
  readonly outcome: "win" | "loss";
  readonly mistakes: number;
  readonly guesses: readonly (readonly Difficulty[])[];
}

/**
 * The internal-consistency contract of a finished daily record: every uniform
 * row is a correct group, every non-uniform row is a mistake, each group is
 * solved at most once, a win solves all four groups before the fourth mistake,
 * and a loss spends all four mistakes without having solved the fourth group.
 * The route contract refines its payload with this so a malformed record can
 * never reach the database — restore and share both rebuild from these rows.
 */
export function isValidDailyFinishFacts(
  facts: DailyFinishFacts,
  maxMistakes = MAX_DAILY_MISTAKES,
): boolean {
  const uniformRows = facts.guesses.filter(isUniformDailyRow);
  const uniformDifficulties = new Set(uniformRows.map((row) => row[0]!));
  const mistakes = facts.guesses.length - uniformRows.length;

  return (
    facts.mistakes >= 0 &&
    facts.mistakes <= maxMistakes &&
    mistakes === facts.mistakes &&
    uniformRows.length <= DAILY_SELECTION_SIZE &&
    uniformDifficulties.size === uniformRows.length &&
    (facts.outcome === "win"
      ? uniformRows.length === DAILY_SELECTION_SIZE && facts.mistakes < maxMistakes
      : facts.mistakes === maxMistakes && uniformRows.length < DAILY_SELECTION_SIZE)
  );
}
