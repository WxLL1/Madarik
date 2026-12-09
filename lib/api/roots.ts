import { z } from "zod";

const rootsDerivativeSchema = z.strictObject({
  word: z.string().min(1),
  pattern: z.string().min(1),
  gloss: z.string().min(1),
});

const rootsDistractorSchema = z.strictObject({
  word: z.string().min(1),
  actualRoot: z.string().min(1),
});

export const rootsStageBundleSchema = z.strictObject({
  id: z.number().int().positive(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  root: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  meaning: z.string().min(1),
  words: z.array(z.string().min(1)).length(9),
  derivatives: z.array(rootsDerivativeSchema).length(5),
  distractors: z.array(rootsDistractorSchema).length(4),
});
export type RootsStageBundle = z.infer<typeof rootsStageBundleSchema>;

export const rootsNextResponseSchema = z.strictObject({
  stages: z.array(rootsStageBundleSchema).length(3),
  session_token: z.string().min(1).nullable(),
});
export type RootsNextResponse = z.infer<typeof rootsNextResponseSchema>;

export const rootsSubmittedStageSchema = z.strictObject({
  puzzleId: z.number().int().positive(),
  picks: z.array(z.string().min(1)).min(1).max(9),
});

export const rootsSubmitRequestSchema = z.strictObject({
  session_token: z.string().min(1),
  stages: z.array(rootsSubmittedStageSchema).min(1).max(3),
  elapsed_ms: z.number().int().min(0).max(86_400_000).optional(),
});
export type RootsSubmitRequest = z.infer<typeof rootsSubmitRequestSchema>;
