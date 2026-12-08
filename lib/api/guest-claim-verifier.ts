import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { sameJsonPayload } from "@/lib/api/canonical-json";
import {
  verifyDailyLogicSolution,
  verifyDailyLogicSolutionById,
  verifyDailySudokuSolution,
} from "@/lib/api/daily-server";
import type { GameErrorCode } from "@/lib/api/game-errors";
import {
  getDailyStagesMinimumDurationMs,
  getMatrixMinimumDurationMs,
  getNBackMinimumDurationMs,
  getReverseRecallMinimumDurationMs,
  getWordConnectionsMinimumDurationMs,
} from "@/lib/api/game-session-token";
import type { GuestProofSubmission } from "@/lib/api/guest-claim-schemas";
import {
  GUEST_CLAIM_TTL_MS,
  GUEST_START_TTL_MS,
  type GuestBlitzClaimDetails,
  verifyGuestStartToken,
} from "@/lib/api/guest-claim-token";
import { getCachedDailyBundle } from "@/lib/api/public-cache";
import { verifyGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import {
  verifySudokuChallengeSolution,
  verifySudokuChallengeToken,
} from "@/lib/api/sudoku-challenge-token";
import { getServerEnv } from "@/lib/env.server";
import {
  DAILY_STAGE_COUNT,
  isValidDailyBundleFinish,
  stripDailyStageProofs,
} from "@/lib/game/daily-bundle";
import {
  getPuzzleNumber,
  getRiyadhToday,
  type CivilDate,
} from "@/lib/game/riyadh-date";
import type { GameKey } from "@/lib/progression/daily-challenges";
import type { Database } from "@/lib/supabase/database.types";

const logicPuzzleRowSchema = z.strictObject({
  size: z.number().int(),
  solution: z.unknown(),
});

export interface VerifiedGuestClaimSpec {
  readonly nonce: string;
  readonly game: GameKey;
  readonly mode: string | null;
  readonly score: number;
  readonly payload: unknown;
  readonly platformDay?: CivilDate;
  readonly blitzRun?: GuestBlitzClaimDetails;
}

export type GuestProofVerifyOutcome =
  | { readonly ok: true; readonly spec: VerifiedGuestClaimSpec }
  | { readonly ok: false; readonly errorCode: GameErrorCode };

function mapStartTokenFailure(
  reason: "invalid" | "expired" | "mismatch",
): GameErrorCode {
  return reason === "expired" ? "CLAIM_EXPIRED" : "INVALID_PAYLOAD";
}

/**
 * Shared server-side verifier for raw guest proofs across all 8 games, used by
 * both `POST /api/games/guest/prepare-claim` and direct submissions to
 * `POST /api/games/claim-guest-run`.
 */
export async function verifyGuestProofSubmission(options: {
  readonly client: SupabaseClient<Database>;
  readonly submission: GuestProofSubmission;
  readonly nowMs?: number;
  readonly startMaxAgeMs?: number;
  readonly proofMaxAgeMs?: number;
}): Promise<GuestProofVerifyOutcome> {
  const nowMs = options.nowMs ?? Date.now();
  const startMaxAgeMs = options.startMaxAgeMs ?? GUEST_START_TTL_MS;
  const proofMaxAgeMs = options.proofMaxAgeMs ?? GUEST_CLAIM_TTL_MS;
  const today = getRiyadhToday(new Date(nowMs));
  const { submission, client } = options;

  switch (submission.game) {
    case "speed_blitz": {
      const tokenState = verifyGuestBlitzRunToken(submission.guest_token);
      if (tokenState === null || tokenState.nonce === undefined) {
        return { ok: false, errorCode: "INVALID_PAYLOAD" };
      }
      if (nowMs - tokenState.startedAtMs > proofMaxAgeMs) {
        return { ok: false, errorCode: "CLAIM_EXPIRED" };
      }
      return {
        ok: true,
        spec: {
          nonce: tokenState.nonce,
          game: "speed_blitz",
          mode: null,
          score: tokenState.score,
          payload: {
            max_combo: tokenState.maxCombo,
            correct: tokenState.correct,
            wrong: tokenState.wrong,
          },
          blitzRun: {
            issuedIds: tokenState.issuedIds,
            answeredIds: tokenState.answeredIds,
            startedAtMs: tokenState.startedAtMs,
            maxCombo: tokenState.maxCombo,
            correct: tokenState.correct,
            wrong: tokenState.wrong,
          },
        },
      };
    }

    case "sudoku": {
      // Allow unbounded signature check first so expired tokens cleanly report
      // CLAIM_EXPIRED (410) instead of a vague 400.
      const unaged = verifySudokuChallengeToken(submission.challenge_token, {
        expectedUserId: null,
        ttlMs: Number.MAX_SAFE_INTEGER,
        nowMs,
      });
      if (unaged === null) {
        return { ok: false, errorCode: "INVALID_PAYLOAD" };
      }
      if (nowMs - unaged.issuedAtMs > startMaxAgeMs) {
        return { ok: false, errorCode: "CLAIM_EXPIRED" };
      }
      if (!verifySudokuChallengeSolution(unaged, submission.solution)) {
        return { ok: false, errorCode: "SOLUTION_MISMATCH" };
      }
      return {
        ok: true,
        spec: {
          nonce: unaged.nonce,
          game: "sudoku",
          mode: String(unaged.size),
          score: 0,
          payload: { challenge_nonce: unaged.nonce },
        },
      };
    }

    case "logic_grid": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "logic_grid",
        expectedLogicPuzzleId: submission.puzzle_id,
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }

      const { data, error } = await client
        .from("logic_puzzles")
        .select("size, solution")
        .eq("id", submission.puzzle_id)
        .eq("status", "approved")
        .maybeSingle();

      if (error) {
        return { ok: false, errorCode: "PUZZLE_UNAVAILABLE" };
      }

      const row = logicPuzzleRowSchema.safeParse(data);
      if (!row.success || data === null) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }
      if (!sameJsonPayload(submission.mapping, row.data.solution)) {
        return { ok: false, errorCode: "SOLUTION_MISMATCH" };
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "logic_grid",
          mode: String(row.data.size),
          score: 0,
          payload: { puzzle_id: submission.puzzle_id },
        },
      };
    }

    case "daily_puzzle": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "daily_puzzle",
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }
      if (verifiedStart.payload.day !== today) {
        return { ok: false, errorCode: "CLAIM_EXPIRED" };
      }

      const strippedStages = stripDailyStageProofs(submission.stages);
      if (
        !isValidDailyBundleFinish(
          {
            outcome: submission.outcome,
            stagesPassed: submission.stages_passed,
            totalMistakes: submission.total_mistakes,
            stages: strippedStages,
          },
          today,
        )
      ) {
        return { ok: false, errorCode: "INVALID_PAYLOAD" };
      }

      const minimumMs = getDailyStagesMinimumDurationMs(
        today,
        0,
        DAILY_STAGE_COUNT,
        submission.stages,
      );
      if (nowMs - verifiedStart.payload.issuedAtMs < minimumMs) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }

      for (const stage of submission.stages) {
        if (!stage.passed) {
          continue;
        }

        if (stage.game === "sudoku") {
          if (
            stage.sudokuSolution === undefined ||
            !verifyDailySudokuSolution(
              today,
              stage.stageIndex,
              stage.difficulty,
              stage.sudokuSolution,
            )
          ) {
            return { ok: false, errorCode: "SOLUTION_MISMATCH" };
          }
        } else if (stage.game === "logic_grid") {
          if (stage.logicSolution === undefined) {
            return { ok: false, errorCode: "SOLUTION_MISMATCH" };
          }

          let cachedPuzzleId: number | null = null;
          try {
            const { MADARIK_LAUNCH_DATE } = getServerEnv();
            const number = getPuzzleNumber(MADARIK_LAUNCH_DATE, today);
            const bundle = await getCachedDailyBundle(today, number);
            const bundleStage = bundle.stages[stage.stageIndex];
            if (
              bundleStage?.game === "logic_grid" &&
              bundleStage.difficulty === stage.difficulty
            ) {
              cachedPuzzleId = bundleStage.puzzleId;
            }
          } catch (error) {
            if (process.env.NODE_ENV !== "test") {
              const message = error instanceof Error ? error.message : "";
              if (
                message.includes("DAILY_PUZZLE_NOT_FOUND") ||
                message.includes("DAILY_PUZZLE_UNAVAILABLE")
              ) {
                return { ok: false, errorCode: "PUZZLE_UNAVAILABLE" };
              }
              throw error;
            }
            // Fallback to direct DB resolution when cache store is unavailable in unit tests.
          }

          const logicCheck =
            cachedPuzzleId !== null
              ? await verifyDailyLogicSolutionById(
                  client,
                  cachedPuzzleId,
                  stage.logicSolution,
                )
              : await verifyDailyLogicSolution(
                  client,
                  today,
                  stage.stageIndex,
                  stage.difficulty,
                  stage.logicSolution,
                );
          if (!logicCheck.ok) {
            return { ok: false, errorCode: "PUZZLE_UNAVAILABLE" };
          }
          if (!logicCheck.valid) {
            return { ok: false, errorCode: "SOLUTION_MISMATCH" };
          }
        }
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "daily_puzzle",
          mode: null,
          score: submission.stages_passed,
          platformDay: today,
          payload: {
            outcome: submission.outcome,
            stages_passed: submission.stages_passed,
            total_mistakes: submission.total_mistakes,
            ...(submission.elapsed_ms !== undefined
              ? { elapsed_ms: submission.elapsed_ms }
              : {}),
            stages: strippedStages,
          },
        },
      };
    }

    case "word_connections": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "word_connections",
        expectedPuzzleId: submission.puzzle_id,
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }

      if (
        nowMs - verifiedStart.payload.issuedAtMs <
        getWordConnectionsMinimumDurationMs()
      ) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "word_connections",
          mode: null,
          score: 0,
          payload: {
            puzzle_id: submission.puzzle_id,
            outcome: submission.outcome,
            mistakes: submission.mistakes,
            ...(submission.elapsed_ms !== undefined
              ? { elapsed_ms: submission.elapsed_ms }
              : {}),
            guesses: submission.guesses,
          },
        },
      };
    }

    case "matrix": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "matrix",
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }

      if (
        nowMs - verifiedStart.payload.issuedAtMs <
        getMatrixMinimumDurationMs(submission.best_level)
      ) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "matrix",
          mode: null,
          score: 0,
          payload: { best_level: submission.best_level },
        },
      };
    }

    case "n_back": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "n_back",
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }

      if (nowMs - verifiedStart.payload.issuedAtMs < getNBackMinimumDurationMs()) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "n_back",
          mode: String(submission.level),
          score: 0,
          payload: {
            level: submission.level,
            correct: submission.correct,
            decisions: submission.decisions,
          },
        },
      };
    }

    case "reverse_recall": {
      const verifiedStart = verifyGuestStartToken(submission.guest_start_token, {
        expectedGame: "reverse_recall",
        maxAgeMs: startMaxAgeMs,
        nowMs,
      });
      if (!verifiedStart.ok) {
        return { ok: false, errorCode: mapStartTokenFailure(verifiedStart.reason) };
      }

      if (
        nowMs - verifiedStart.payload.issuedAtMs <
        getReverseRecallMinimumDurationMs(submission.levels_completed)
      ) {
        return { ok: false, errorCode: "INVALID_RESULT" };
      }

      return {
        ok: true,
        spec: {
          nonce: verifiedStart.payload.nonce,
          game: "reverse_recall",
          mode: null,
          score: 0,
          payload: {
            levels_completed: submission.levels_completed,
            best_length: submission.best_length,
          },
        },
      };
    }
  }
}
