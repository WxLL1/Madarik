"use client";

import { gameSessionStartResponseSchema } from "@/lib/api/game-payloads";
import { postGameJson } from "@/lib/api/game-post";

export type ClientSessionStartGame = "matrix" | "n_back" | "reverse_recall";

/**
 * Requests a short-lived server-signed session token before a signed-in user
 * starts a client-scored standalone run (`matrix`, `n_back`, `reverse_recall`).
 */
export async function startClientGameSession(
  game: ClientSessionStartGame,
): Promise<string> {
  const response = await postGameJson(
    "/api/games/session/start",
    { game },
    gameSessionStartResponseSchema,
  );
  return response.session_token;
}
