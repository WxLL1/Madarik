import { z } from "zod";

import {
  dailyFinishFields,
  hasValidDailyFinishBundle,
  hasValidNBackCounts,
  hasValidReverseRecallLength,
  matrixFinishFields,
  nBackFinishFields,
  reverseRecallFinishFields,
  wordConnectionsFinishFields,
} from "@/lib/api/game-payloads";
import { gameResultSummarySchema } from "@/lib/api/game-result";
import { isValidDailyFinishFacts } from "@/lib/game/daily-connections";
import { GAME_KEYS } from "@/lib/progression/daily-challenges";

/**
 * Shared client/server Zod contracts for E3.2 "Claim This Run" guest proof
 * minting and authenticated claim execution.
 */

export const guestSessionStartSchema = z.strictObject({
  game: z.enum([
    "daily_puzzle",
    "word_connections",
    "matrix",
    "logic_grid",
    "n_back",
    "reverse_recall",
  ]),
  puzzle_id: z.uuid().optional(),
  logic_puzzle_id: z.number().int().positive().optional(),
});
export type GuestSessionStartInput = z.infer<typeof guestSessionStartSchema>;

export const guestSessionStartResponseSchema = z.strictObject({
  guest_start_token: z.string().min(1),
});
export type GuestSessionStartResponse = z.infer<typeof guestSessionStartResponseSchema>;

const speedBlitzGuestProofSchema = z.strictObject({
  game: z.literal("speed_blitz"),
  guest_token: z.string().min(1),
});

const sudokuGuestProofSchema = z.strictObject({
  game: z.literal("sudoku"),
  challenge_token: z.string().min(1),
  solution: z.unknown(),
});

const logicGridGuestProofSchema = z.strictObject({
  game: z.literal("logic_grid"),
  guest_start_token: z.string().min(1),
  puzzle_id: z.number().int().positive(),
  mapping: z.unknown(),
});

const dailyGuestProofSchema = z
  .strictObject({
    game: z.literal("daily_puzzle"),
    guest_start_token: z.string().min(1),
    ...dailyFinishFields,
  })
  .refine(hasValidDailyFinishBundle, {
    message: "Daily puzzle outcome, stages, and mistakes are inconsistent",
  });

const wordConnectionsGuestProofSchema = z
  .strictObject({
    game: z.literal("word_connections"),
    guest_start_token: z.string().min(1),
    ...wordConnectionsFinishFields,
  })
  .refine(isValidDailyFinishFacts, {
    message: "Word connections outcome, mistakes, and guesses are inconsistent",
  });

const matrixGuestProofSchema = z.strictObject({
  game: z.literal("matrix"),
  guest_start_token: z.string().min(1),
  ...matrixFinishFields,
});

const nBackGuestProofSchema = z
  .strictObject({
    game: z.literal("n_back"),
    guest_start_token: z.string().min(1),
    ...nBackFinishFields,
  })
  .refine(hasValidNBackCounts, "correct cannot exceed decisions");

const reverseRecallGuestProofSchema = z
  .strictObject({
    game: z.literal("reverse_recall"),
    guest_start_token: z.string().min(1),
    ...reverseRecallFinishFields,
  })
  .refine(hasValidReverseRecallLength, "best_length must equal levels_completed + 3");

export const guestProofSubmissionSchema = z.union([
  speedBlitzGuestProofSchema,
  sudokuGuestProofSchema,
  logicGridGuestProofSchema,
  dailyGuestProofSchema,
  wordConnectionsGuestProofSchema,
  matrixGuestProofSchema,
  nBackGuestProofSchema,
  reverseRecallGuestProofSchema,
]);
export type GuestProofSubmission = z.infer<typeof guestProofSubmissionSchema>;

export const prepareGuestClaimResponseSchema = z.strictObject({
  claim_token: z.string().min(1),
  game: z.enum(GAME_KEYS),
  expires_at_ms: z.number().int().positive(),
});
export type PrepareGuestClaimResponse = z.infer<typeof prepareGuestClaimResponseSchema>;

export const signedGuestClaimTokenRequestSchema = z.strictObject({
  claim_token: z.string().min(1),
  game: z.enum(GAME_KEYS).optional(),
});

export const claimGuestRunRequestSchema = z.union([
  signedGuestClaimTokenRequestSchema,
  guestProofSubmissionSchema,
]);
export type ClaimGuestRunRequest = z.infer<typeof claimGuestRunRequestSchema>;

export const claimGuestRunResponseSchema = z.strictObject({
  claimed: z.literal(true),
  game: z.enum(GAME_KEYS),
  summary: gameResultSummarySchema,
});
export type ClaimGuestRunResponse = z.infer<typeof claimGuestRunResponseSchema>;
