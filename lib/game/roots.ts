import { normalizeArabic } from "@/lib/game/normalize";
import {
  ROOTS_BANK,
  type RootPuzzleEntry,
  type RootsDifficulty,
} from "@/lib/game/roots-bank";
import { shuffle } from "@/lib/game/shuffle";

export const ROOTS_STAGES_PER_SESSION = 3;
export const ROOTS_DERIVATIONS_PER_STAGE = 5;
export const ROOTS_DISTRACTORS_PER_STAGE = 4;
export const ROOTS_WORDS_PER_STAGE =
  ROOTS_DERIVATIONS_PER_STAGE + ROOTS_DISTRACTORS_PER_STAGE;
export const ROOTS_MAX_LIVES = 3;
export const ROOTS_MIN_DURATION_MS = 12_000;

export interface RootsWordInfo {
  readonly word: string;
  readonly isDerivative: boolean;
  readonly detail: string;
}

export interface RootsStagePlayable {
  readonly id: number;
  readonly difficulty: RootsDifficulty;
  readonly root: readonly [string, string, string];
  readonly rootDisplay: string;
  readonly meaning: string;
  readonly words: readonly string[];
}

export interface RootsTileFeedback {
  readonly word: string;
  readonly isDerivative: boolean;
  readonly detail: string;
}

export interface RootsStageResult {
  readonly puzzleId: number;
  readonly difficulty: RootsDifficulty;
  readonly rootDisplay: string;
  readonly passed: boolean;
  readonly foundCount: number;
  readonly mistakesInStage: number;
}

export type RootsSessionStatus = "in_progress" | "won" | "lost";

export interface RootsSessionState {
  readonly stages: readonly RootPuzzleEntry[];
  readonly shuffledWordsByStage: readonly (readonly string[])[];
  readonly stageIndex: number;
  readonly picksInCurrentStage: readonly string[];
  readonly foundWordsInCurrentStage: readonly string[];
  readonly wrongWordsInCurrentStage: readonly string[];
  readonly feedbackByWordInStage: Readonly<Record<string, RootsTileFeedback>>;
  readonly allPicksByStage: readonly (readonly string[])[];
  readonly completedStages: readonly RootsStageResult[];
  readonly livesRemaining: number;
  readonly mistakes: number;
  readonly correctDerivations: number;
  readonly status: RootsSessionStatus;
}

export function formatRootDisplay(root: readonly [string, string, string]): string {
  return `${root[0]} - ${root[1]} - ${root[2]}`;
}

export function getRootPuzzleById(id: number): RootPuzzleEntry | undefined {
  return ROOTS_BANK.find((entry) => entry.id === id);
}

/**
 * Selects one difficulty-1, one difficulty-2, and one difficulty-3 root entry
 * from the curated MSA bank so every session progresses gently in challenge.
 */
export function selectRootsSessionEntries(
  random: () => number = Math.random,
  excludeIds: readonly number[] = [],
): readonly [RootPuzzleEntry, RootPuzzleEntry, RootPuzzleEntry] {
  const excluded = new Set(excludeIds);
  const pickTier = (difficulty: RootsDifficulty): RootPuzzleEntry => {
    const tierEntries = ROOTS_BANK.filter((item) => item.difficulty === difficulty);
    const fresh = tierEntries.filter((item) => !excluded.has(item.id));
    const pool = fresh.length > 0 ? fresh : tierEntries;
    const index = Math.floor(random() * pool.length) % pool.length;
    return pool[index]!;
  };

  return [pickTier(1), pickTier(2), pickTier(3)];
}

export function createPlayableStage(
  entry: RootPuzzleEntry,
  shuffledWords: readonly string[],
): RootsStagePlayable {
  return {
    id: entry.id,
    difficulty: entry.difficulty,
    root: entry.root,
    rootDisplay: formatRootDisplay(entry.root),
    meaning: entry.meaning,
    words: shuffledWords,
  };
}

export function createRootsSession(
  entries: readonly RootPuzzleEntry[],
  random: () => number = Math.random,
  shuffledWordsOverride?: readonly (readonly string[])[],
): RootsSessionState {
  if (entries.length !== ROOTS_STAGES_PER_SESSION) {
    throw new RangeError(
      `Roots session requires exactly ${ROOTS_STAGES_PER_SESSION} stages.`,
    );
  }

  const shuffledWordsByStage =
    shuffledWordsOverride !== undefined &&
    shuffledWordsOverride.length === entries.length
      ? shuffledWordsOverride
      : entries.map((entry) =>
          shuffle(
            [
              ...entry.derivatives.map((item) => item.word),
              ...entry.distractors.map((item) => item.word),
            ],
            random,
          ),
        );

  return {
    stages: entries,
    shuffledWordsByStage,
    stageIndex: 0,
    picksInCurrentStage: [],
    foundWordsInCurrentStage: [],
    wrongWordsInCurrentStage: [],
    feedbackByWordInStage: {},
    allPicksByStage: entries.map(() => []),
    completedStages: [],
    livesRemaining: ROOTS_MAX_LIVES,
    mistakes: 0,
    correctDerivations: 0,
    status: "in_progress",
  };
}

function resolveWordLookup(
  entry: RootPuzzleEntry,
  word: string,
): RootsTileFeedback | null {
  const normalizedTarget = normalizeArabic(word);

  for (const deriv of entry.derivatives) {
    if (normalizeArabic(deriv.word) === normalizedTarget) {
      return {
        word: deriv.word,
        isDerivative: true,
        detail: `الوزن: ${deriv.pattern} — ${deriv.gloss}`,
      };
    }
  }

  for (const dist of entry.distractors) {
    if (normalizeArabic(dist.word) === normalizedTarget) {
      return {
        word: dist.word,
        isDerivative: false,
        detail: `من جذر: ${dist.actualRoot}`,
      };
    }
  }

  return null;
}

/**
 * Pure tap transition for a single word tile in the active 3×3 root grid:
 * ignores already-picked words or finished sessions, awards progress on valid
 * derivations, deducts one life on deceptive distractors, and transitions cleanly.
 */
export function pickRootWord(
  state: RootsSessionState,
  word: string,
): RootsSessionState {
  if (state.status !== "in_progress") {
    return state;
  }

  const currentEntry = state.stages[state.stageIndex];
  if (!currentEntry) {
    return state;
  }

  if (state.picksInCurrentStage.includes(word)) {
    return state;
  }

  const resolved = resolveWordLookup(currentEntry, word);
  if (resolved === null) {
    return state;
  }

  const nextPicks = [...state.picksInCurrentStage, word];
  const nextAllPicks = state.allPicksByStage.map((list, idx) =>
    idx === state.stageIndex ? nextPicks : list,
  );
  const nextFeedback: Record<string, RootsTileFeedback> = {
    ...state.feedbackByWordInStage,
    [word]: resolved,
  };

  if (resolved.isDerivative) {
    const nextFound = [...state.foundWordsInCurrentStage, word];
    const nextCorrectTotal = state.correctDerivations + 1;
    const stageCleared = nextFound.length === ROOTS_DERIVATIONS_PER_STAGE;

    if (!stageCleared) {
      return {
        ...state,
        picksInCurrentStage: nextPicks,
        foundWordsInCurrentStage: nextFound,
        feedbackByWordInStage: nextFeedback,
        allPicksByStage: nextAllPicks,
        correctDerivations: nextCorrectTotal,
      };
    }

    const stageResult: RootsStageResult = {
      puzzleId: currentEntry.id,
      difficulty: currentEntry.difficulty,
      rootDisplay: formatRootDisplay(currentEntry.root),
      passed: true,
      foundCount: nextFound.length,
      mistakesInStage: state.wrongWordsInCurrentStage.length,
    };
    const nextCompleted = [...state.completedStages, stageResult];
    const isFinalStage = state.stageIndex + 1 >= state.stages.length;

    if (isFinalStage) {
      return {
        ...state,
        picksInCurrentStage: nextPicks,
        foundWordsInCurrentStage: nextFound,
        feedbackByWordInStage: nextFeedback,
        allPicksByStage: nextAllPicks,
        completedStages: nextCompleted,
        correctDerivations: nextCorrectTotal,
        status: "won",
      };
    }

    return {
      ...state,
      stageIndex: state.stageIndex + 1,
      picksInCurrentStage: [],
      foundWordsInCurrentStage: [],
      wrongWordsInCurrentStage: [],
      feedbackByWordInStage: {},
      allPicksByStage: nextAllPicks,
      completedStages: nextCompleted,
      correctDerivations: nextCorrectTotal,
    };
  }

  const nextWrong = [...state.wrongWordsInCurrentStage, word];
  const nextMistakes = state.mistakes + 1;
  const nextLives = Math.max(0, state.livesRemaining - 1);
  const lostRun = nextLives === 0;

  if (!lostRun) {
    return {
      ...state,
      picksInCurrentStage: nextPicks,
      wrongWordsInCurrentStage: nextWrong,
      feedbackByWordInStage: nextFeedback,
      allPicksByStage: nextAllPicks,
      livesRemaining: nextLives,
      mistakes: nextMistakes,
    };
  }

  const finalStageResult: RootsStageResult = {
    puzzleId: currentEntry.id,
    difficulty: currentEntry.difficulty,
    rootDisplay: formatRootDisplay(currentEntry.root),
    passed: false,
    foundCount: state.foundWordsInCurrentStage.length,
    mistakesInStage: nextWrong.length,
  };

  return {
    ...state,
    picksInCurrentStage: nextPicks,
    wrongWordsInCurrentStage: nextWrong,
    feedbackByWordInStage: nextFeedback,
    allPicksByStage: nextAllPicks,
    completedStages: [...state.completedStages, finalStageResult],
    livesRemaining: 0,
    mistakes: nextMistakes,
    status: "lost",
  };
}

export interface EvaluatedRootsSubmission {
  readonly outcome: "win" | "loss";
  readonly stagesPassed: number;
  readonly correctDerivations: number;
  readonly mistakes: number;
  readonly puzzleIds: readonly number[];
}

/**
 * Authoritative server-side verification of a submitted 3-stage Roots run:
 * replays each stage's picked word list against `ROOTS_BANK`, rejecting
 * malformed/unknown IDs, duplicate words, or impossible post-end submissions.
 */
export function verifyRootsSubmission(input: {
  readonly expectedPuzzleIds: readonly number[];
  readonly stages: readonly {
    readonly puzzleId: number;
    readonly picks: readonly string[];
  }[];
}): EvaluatedRootsSubmission | null {
  if (input.expectedPuzzleIds.length !== ROOTS_STAGES_PER_SESSION) {
    return null;
  }

  if (
    input.stages.length === 0 ||
    input.stages.length > ROOTS_STAGES_PER_SESSION
  ) {
    return null;
  }

  const entries: RootPuzzleEntry[] = [];
  for (const id of input.expectedPuzzleIds) {
    const found = getRootPuzzleById(id);
    if (!found) {
      return null;
    }
    entries.push(found);
  }

  let state = createRootsSession(entries);
  for (let i = 0; i < input.stages.length; i += 1) {
    const submittedStage = input.stages[i]!;
    if (submittedStage.puzzleId !== input.expectedPuzzleIds[i]) {
      return null;
    }
    if (state.status !== "in_progress" || state.stageIndex !== i) {
      return null;
    }

    const seenInStage = new Set<string>();
    for (const pick of submittedStage.picks) {
      if (state.status !== "in_progress" || state.stageIndex !== i) {
        return null;
      }
      if (seenInStage.has(pick)) {
        return null;
      }
      const entry = entries[i]!;
      const resolved = resolveWordLookup(entry, pick);
      if (resolved === null) {
        return null;
      }
      seenInStage.add(pick);
      state = pickRootWord(state, pick);
    }

    // If neither stage cleared nor run lost cleanly after exhausting picks on the last submitted stage, reject incomplete payload.
    if (
      i < input.stages.length - 1 &&
      state.stageIndex !== i + 1
    ) {
      return null;
    }
  }

  if (state.status === "in_progress") {
    return null;
  }

  return {
    outcome: state.status === "won" ? "win" : "loss",
    stagesPassed: state.completedStages.filter((stage) => stage.passed).length,
    correctDerivations: state.correctDerivations,
    mistakes: state.mistakes,
    puzzleIds: entries.map((item) => item.id),
  };
}
