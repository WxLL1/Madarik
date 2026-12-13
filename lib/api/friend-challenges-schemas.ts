import { z } from "zod";

import {
  friendChallengeCodeSchema,
  logicGridDuelMetricsSchema,
  speedBlitzDuelMetricsSchema,
  sudokuDuelMetricsSchema,
  wordConnectionsDuelMetricsSchema,
} from "@/lib/game/friend-challenge";
import { logicPayloadSchema, logicSizeSchema } from "@/lib/game/logic-grid";
import { puzzleSchema } from "@/lib/game/schemas";
import { sudokuSizeSchema, sudokuValuesSchema } from "@/lib/game/sudoku";

const speedBlitzCreateChallengeSchema = z.strictObject({
  game: z.literal("speed_blitz"),
  run_id: z.uuid().optional(),
  guest_token: z.string().min(1).optional(),
});

const wordConnectionsCreateChallengeSchema = z.strictObject({
  game: z.literal("word_connections"),
  puzzle_id: z.uuid(),
  outcome: z.enum(["win", "loss"]),
  mistakes: z.number().int().min(0).max(4),
  time_ms: z.number().int().min(0).max(3_600_000),
});

const sudokuCreateChallengeSchema = z.strictObject({
  game: z.literal("sudoku"),
  challenge_token: z.string().min(1),
  solution: sudokuValuesSchema,
  time_ms: z.number().int().min(0).max(7_200_000),
});

const logicGridCreateChallengeSchema = z.strictObject({
  game: z.literal("logic_grid"),
  puzzle_id: z.number().int().positive(),
  mapping: z
    .array(z.array(z.number().int().min(0).max(3)))
    .min(3)
    .max(4),
  time_ms: z.number().int().min(0).max(7_200_000),
});

export const createFriendChallengeRequestSchema = z.discriminatedUnion("game", [
  speedBlitzCreateChallengeSchema,
  wordConnectionsCreateChallengeSchema,
  sudokuCreateChallengeSchema,
  logicGridCreateChallengeSchema,
]);
export type CreateFriendChallengeRequest = z.infer<
  typeof createFriendChallengeRequestSchema
>;

export const createFriendChallengeResponseSchema = z.strictObject({
  code: friendChallengeCodeSchema,
  game: z.enum(["speed_blitz", "word_connections", "sudoku", "logic_grid"]),
  url: z.string().min(1),
  shareText: z.string().min(1),
  whatsappUrl: z.string().min(1),
  xUrl: z.string().min(1),
  expiresAt: z.string().min(1),
});
export type CreateFriendChallengeResponse = z.infer<
  typeof createFriendChallengeResponseSchema
>;

export const friendChallengeHeaderSchema = z.strictObject({
  code: friendChallengeCodeSchema,
  creatorDisplayName: z.string().min(1),
  creatorScore: z.number().int().min(0),
  createdAt: z.string().min(1),
  expiresAt: z.string().min(1),
});

export const loadedFriendChallengeSchema = z.discriminatedUnion("game", [
  friendChallengeHeaderSchema.extend({
    game: z.literal("speed_blitz"),
    creatorMetrics: speedBlitzDuelMetricsSchema,
    questionCount: z.number().int().min(1).max(160),
  }),
  friendChallengeHeaderSchema.extend({
    game: z.literal("word_connections"),
    creatorMetrics: wordConnectionsDuelMetricsSchema,
    puzzle: puzzleSchema,
    session_token: z.string().min(1).nullable(),
  }),
  friendChallengeHeaderSchema.extend({
    game: z.literal("sudoku"),
    creatorMetrics: sudokuDuelMetricsSchema,
    puzzle: z.strictObject({
      challenge_token: z.string().min(1),
      size: sudokuSizeSchema,
      payload: z.strictObject({
        givens: sudokuValuesSchema,
      }),
    }),
    canRecordXp: z.boolean(),
    remainingToUnlock: z.number().int().min(0).nullable(),
  }),
  friendChallengeHeaderSchema.extend({
    game: z.literal("logic_grid"),
    creatorMetrics: logicGridDuelMetricsSchema,
    puzzle: z.strictObject({
      id: z.number().int().positive(),
      size: logicSizeSchema,
      payload: logicPayloadSchema,
    }),
  }),
]);
export type LoadedFriendChallenge = z.infer<typeof loadedFriendChallengeSchema>;

export const verifyFriendChallengeRequestSchema = z.discriminatedUnion("game", [
  z.strictObject({
    game: z.literal("sudoku"),
    challenge_token: z.string().min(1),
    solution: sudokuValuesSchema,
  }),
  z.strictObject({
    game: z.literal("logic_grid"),
    puzzle_id: z.number().int().positive(),
    mapping: z
      .array(z.array(z.number().int().min(0).max(3)))
      .min(3)
      .max(4),
  }),
]);
export type VerifyFriendChallengeRequest = z.infer<
  typeof verifyFriendChallengeRequestSchema
>;

export const verifyFriendChallengeResponseSchema = z.strictObject({
  valid: z.boolean(),
});
