import { z } from "zod";

import {
  addLogicPayloadIssues,
  logicPayloadSchema,
  logicSizeSchema,
} from "@/lib/game/logic-grid";

/**
 * The GET /api/games/logic/next response contract (PRD §5.13, §8): one
 * approved puzzle without its stored solution, the repeat indicator when the
 * signed-in player's unsolved pool is exhausted, and the full approved puzzle
 * catalog (titles, sizes, solved status) for the puzzle picker.
 */

export const logicNextPuzzleSchema = z
  .strictObject({
    id: z.number().int().positive(),
    size: logicSizeSchema,
    payload: logicPayloadSchema,
  })
  .superRefine((puzzle, context) => {
    addLogicPayloadIssues(puzzle, context);
  });

export type LogicNextPuzzle = z.infer<typeof logicNextPuzzleSchema>;

export const logicCatalogItemSchema = z.strictObject({
  id: z.number().int().positive(),
  size: logicSizeSchema,
  title: z.string().min(1),
  solved: z.boolean(),
});

export type LogicCatalogItem = z.infer<typeof logicCatalogItemSchema>;

export const logicNextResponseSchema = z.strictObject({
  puzzle: logicNextPuzzleSchema,
  repeat: z.boolean(),
  catalog: z.array(logicCatalogItemSchema),
});

export type LogicNextResponse = z.infer<typeof logicNextResponseSchema>;

/** Canonical sort order for Logic Grid catalog entries: size asc, then id asc. */
export function sortLogicCatalogItems(
  items: readonly LogicCatalogItem[],
): LogicCatalogItem[] {
  return [...items].sort((left, right) => left.size - right.size || left.id - right.id);
}
