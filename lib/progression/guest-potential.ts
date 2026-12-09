import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import type { NBackLevel } from "@/lib/game/n-back";
import type { CivilDate } from "@/lib/game/riyadh-date";
import type { SudokuSize } from "@/lib/game/sudoku-core";
import {
  challengeQualifiesResult,
  getArabicGameTitle,
  getDailyChallengesForDate,
} from "@/lib/progression/daily-challenges";
import {
  blitzRunXp,
  DAILY_CHALLENGE_XP,
  dailyPuzzleXp,
  logicSolveXp,
  matrixRunXp,
  nBackSessionXp,
  reverseRecallSessionXp,
  rootsSessionXp,
  SUDOKU_SOLVE_XP,
  WORD_CONNECTIONS_LOSS_XP,
  wordConnectionsWinXp,
} from "@/lib/progression/xp";

export type GuestFinishedRunFacts =
  | { readonly game: "daily_puzzle"; readonly stagesPassed: number }
  | {
      readonly game: "word_connections";
      readonly outcome: "win" | "loss";
      readonly mistakes: number;
    }
  | { readonly game: "matrix"; readonly bestLevel: number }
  | { readonly game: "sudoku"; readonly size: SudokuSize }
  | { readonly game: "logic_grid"; readonly size: LogicGridSize }
  | {
      readonly game: "n_back";
      readonly level: NBackLevel;
      readonly correct: number;
      readonly decisions: number;
      readonly accuracy: number;
    }
  | {
      readonly game: "reverse_recall";
      readonly levelsCompleted: number;
      readonly bestLength: number;
    }
  | { readonly game: "speed_blitz"; readonly score: number; readonly maxCombo: number }
  | {
      readonly game: "roots";
      readonly outcome: "win" | "loss";
      readonly stagesPassed: number;
      readonly mistakes: number;
    };

export interface GuestPotentialRewardSummary {
  readonly baseXp: number;
  readonly dailyChallengeBonusXp: number;
  readonly totalPotentialXp: number;
}

/**
 * Pure reference calculator matching `record_game_result` SQL XP rules and
 * today's daily-challenge bonus so guests see exact potential rewards before
 * signing in — zero invented values (PRD §5.7, §5.9; E3.1).
 */
export function computeGuestPotentialReward(
  facts: GuestFinishedRunFacts,
  riyadhToday: CivilDate | null,
): GuestPotentialRewardSummary {
  let baseXp: number;
  switch (facts.game) {
    case "daily_puzzle":
      baseXp = dailyPuzzleXp(facts.stagesPassed);
      break;
    case "word_connections":
      baseXp =
        facts.outcome === "win"
          ? wordConnectionsWinXp(facts.mistakes)
          : WORD_CONNECTIONS_LOSS_XP;
      break;
    case "matrix":
      baseXp = matrixRunXp(facts.bestLevel);
      break;
    case "sudoku":
      baseXp = SUDOKU_SOLVE_XP[facts.size];
      break;
    case "logic_grid":
      baseXp = logicSolveXp(facts.size === 3 ? 50 : 90);
      break;
    case "n_back":
      baseXp = nBackSessionXp(facts.correct, facts.decisions);
      break;
    case "reverse_recall":
      baseXp = reverseRecallSessionXp(facts.levelsCompleted);
      break;
    case "speed_blitz":
      baseXp = blitzRunXp(facts.score, facts.maxCombo);
      break;
    case "roots":
      baseXp = rootsSessionXp(facts.outcome, facts.stagesPassed, facts.mistakes);
      break;
  }

  let dailyChallengeBonusXp = 0;
  if (riyadhToday !== null) {
    const challenges = getDailyChallengesForDate(riyadhToday);
    const qualifies = challengeQualifiesResult(challenges, {
      game: facts.game,
      ...(facts.game === "word_connections" || facts.game === "roots"
        ? { solved: facts.outcome === "win" }
        : {}),
      ...(facts.game === "matrix" ? { bestLevel: facts.bestLevel } : {}),
      ...(facts.game === "n_back" ? { accuracy: facts.accuracy } : {}),
      ...(facts.game === "reverse_recall" ? { bestLength: facts.bestLength } : {}),
      ...(facts.game === "speed_blitz" ? { score: facts.score } : {}),
    });
    if (qualifies) {
      dailyChallengeBonusXp = DAILY_CHALLENGE_XP;
    }
  }

  return {
    baseXp,
    dailyChallengeBonusXp,
    totalPotentialXp: baseXp + dailyChallengeBonusXp,
  };
}

/**
 * Estimates where a guest's Speed Blitz score would place on the current Top 20
 * weekly leaderboard (strictly higher entries + 1). Returns `null` when the
 * board is not loaded yet or the run falls outside the visible Top 20.
 */
export function estimatePotentialBlitzRank(
  score: number,
  entries: readonly { readonly value: number }[] | undefined,
): number | null {
  if (!Number.isSafeInteger(score) || score <= 0 || entries === undefined) {
    return null;
  }

  let strictlyHigher = 0;
  for (const entry of entries) {
    if (entry.value > score) {
      strictlyHigher += 1;
    }
  }

  const candidateRank = strictlyHigher + 1;
  if (candidateRank > 20) {
    return null;
  }

  return candidateRank;
}

export { getArabicGameTitle };
