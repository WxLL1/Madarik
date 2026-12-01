import type { DailyVerifyInput } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";
import { z } from "zod";

const dailyVerifyResponseSchema = z.strictObject({
  valid: z.boolean(),
});

export async function verifyDailyStage(input: DailyVerifyInput): Promise<boolean> {
  const result = await postGameJson(
    "/api/games/daily/verify",
    input,
    dailyVerifyResponseSchema,
  );
  return result.valid;
}
