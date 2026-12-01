import { z } from "zod";

import { puzzleSchema } from "@/lib/game/schemas";

export const wordConnectionsNextResponseSchema = z.strictObject({
  puzzle: z.strictObject({
    id: z.uuid(),
    payload: puzzleSchema,
  }),
  repeat: z.boolean(),
  solvedCount: z.number().int().min(0),
  totalCount: z.number().int().min(1),
});

export type WordConnectionsNextResponse = z.infer<
  typeof wordConnectionsNextResponseSchema
>;
