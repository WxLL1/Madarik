import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { sanitizeBlitzQuestionPayload } from "@/lib/api/speed-blitz";
import { shuffle } from "@/lib/game/shuffle";
import type { Database } from "@/lib/supabase/database.types";

/** Draw sizes per tier: enough for the worst-case 90 s answer rate. */
const BLITZ_BUCKET_SIZES = { 1: 60, 2: 40, 3: 60 } as const;

const questionRowSchema = z.strictObject({
  id: z.number().int().positive(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  payload: z.unknown(),
});

export interface DrawnBlitzQuestion {
  readonly id: number;
  readonly tier: 1 | 2 | 3;
  readonly payload: unknown;
}

/**
 * Draws shuffled approved questions from all three tier buckets and strips
 * internal bank-validation metadata before returning to any caller. Shared by
 * both signed-in `/start` and stateless `/guest/start`.
 */
export async function drawApprovedBlitzQuestions(
  client: SupabaseClient<Database>,
): Promise<
  | { readonly ok: true; readonly questions: readonly DrawnBlitzQuestion[] }
  | { readonly ok: false }
> {
  const questions: DrawnBlitzQuestion[] = [];

  for (const tier of [1, 2, 3] as const) {
    const { data, error } = await client
      .from("blitz_questions")
      .select("id, tier, payload")
      .eq("status", "approved")
      .eq("tier", tier);

    if (error) {
      return { ok: false };
    }

    const rows = (data ?? []).flatMap((row) => {
      const parsed = questionRowSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    });

    if (rows.length === 0) {
      return { ok: false };
    }

    const selected = shuffle(rows)
      .slice(0, BLITZ_BUCKET_SIZES[tier])
      .map((question) => ({
        id: question.id,
        tier: question.tier,
        payload: sanitizeBlitzQuestionPayload(question.payload),
      }));

    questions.push(...selected);
  }

  return { ok: true, questions };
}
