import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { sanitizeBlitzQuestionPayload } from "@/lib/api/speed-blitz";
import type { Database } from "@/lib/supabase/database.types";

/** Draw sizes per tier: enough for the worst-case 90 s answer rate. */
export const BLITZ_BUCKET_SIZES = { 1: 60, 2: 40, 3: 60 } as const;

const BLITZ_TIERS = [1, 2, 3] as const;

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
 * Draws a bounded random sample of approved questions across all three tier
 * buckets via `draw_blitz_questions` RPC and strips internal bank-validation
 * metadata before returning to any caller. Shared by both signed-in `/start`
 * and stateless `/guest/start`.
 */
export async function drawApprovedBlitzQuestions(
  client: SupabaseClient<Database>,
): Promise<
  | { readonly ok: true; readonly questions: readonly DrawnBlitzQuestion[] }
  | { readonly ok: false }
> {
  const { data, error } = await client.rpc("draw_blitz_questions", {
    p_t1: BLITZ_BUCKET_SIZES[1],
    p_t2: BLITZ_BUCKET_SIZES[2],
    p_t3: BLITZ_BUCKET_SIZES[3],
  });

  if (error || !Array.isArray(data)) {
    return { ok: false };
  }

  const byTier: Record<1 | 2 | 3, DrawnBlitzQuestion[]> = {
    1: [],
    2: [],
    3: [],
  };
  const seenIds = new Set<number>();

  for (const row of data) {
    const parsed = questionRowSchema.safeParse(row);
    if (!parsed.success || seenIds.has(parsed.data.id)) {
      continue;
    }

    const tier = parsed.data.tier;
    if (byTier[tier].length < BLITZ_BUCKET_SIZES[tier]) {
      seenIds.add(parsed.data.id);
      byTier[tier].push({
        id: parsed.data.id,
        tier,
        payload: sanitizeBlitzQuestionPayload(parsed.data.payload),
      });
    }
  }

  if (BLITZ_TIERS.some((tier) => byTier[tier].length === 0)) {
    return { ok: false };
  }

  return {
    ok: true,
    questions: [...byTier[1], ...byTier[2], ...byTier[3]],
  };
}
