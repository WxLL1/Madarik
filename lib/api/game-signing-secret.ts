import "server-only";

import { getServerEnv } from "@/lib/env.server";

/**
 * Returns the dedicated game-signing and daily-PRNG secret
 * (`MADARIK_GAME_SIGNING_SECRET`), falling back to `BETTER_AUTH_SECRET` when
 * unset so rotating auth secrets never invalidates game tokens or alters
 * today's deterministic daily bundle.
 */
export function getGameSigningSecret(): string {
  const env = getServerEnv();
  return env.MADARIK_GAME_SIGNING_SECRET ?? env.BETTER_AUTH_SECRET;
}
