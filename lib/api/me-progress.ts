import type { MeResponse } from "@/lib/api/me";
import type { GameKey } from "@/lib/progression/daily-challenges";

/**
 * Pure selector over `/api/me` game-progress rows kept separate from
 * `lib/api/me.ts` so UI consumers using only types + this helper do not bundle
 * `meResponseSchema` / Zod into static entry points.
 */
export function getGameProgress(
  me: MeResponse | undefined,
  game: GameKey,
): MeResponse["progress"][number] | undefined {
  return me?.progress.find((entry) => entry.game === game);
}
