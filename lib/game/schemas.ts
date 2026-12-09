import { z } from "zod";

import { normalizeArabic } from "./normalize";

const requiredTextSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Must not be empty");

const wordSchema = requiredTextSchema.refine(
  (value) => normalizeArabic(value).length > 0,
  "Must not be empty after Arabic normalization",
);

export const difficultySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

const optionalNoteSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Note must not be empty when set")
  .refine((value) => value.trim().length <= 240, "Note must be at most 240 characters")
  .optional();

export const groupSchema = z.strictObject({
  label: requiredTextSchema,
  difficulty: difficultySchema,
  words: z.array(wordSchema).length(4),
  note: optionalNoteSchema,
});

export const puzzleSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.literal("word_connections"),
    groups: z.array(groupSchema).length(4),
  })
  .superRefine((puzzle, context) => {
    const seenWords = new Map<string, { groupIndex: number; wordIndex: number }>();

    puzzle.groups.forEach((group, groupIndex) => {
      group.words.forEach((word, wordIndex) => {
        const normalizedWord = normalizeArabic(word);
        const firstOccurrence = seenWords.get(normalizedWord);

        if (firstOccurrence) {
          context.addIssue({
            code: "custom",
            message: `Word duplicates groups.${firstOccurrence.groupIndex}.words.${firstOccurrence.wordIndex} after Arabic normalization`,
            path: ["groups", groupIndex, "words", wordIndex],
          });
        } else {
          seenWords.set(normalizedWord, { groupIndex, wordIndex });
        }
      });
    });
  });

export const dailyPayloadSchema = z.strictObject({
  number: z.number().int().positive(),
  payload: puzzleSchema,
});

export type Difficulty = z.infer<typeof difficultySchema>;
export type PuzzleGroup = z.infer<typeof groupSchema>;
export type Puzzle = z.infer<typeof puzzleSchema>;
export type DailyPayload = z.infer<typeof dailyPayloadSchema>;
