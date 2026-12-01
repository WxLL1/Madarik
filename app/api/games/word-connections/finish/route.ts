import { wordConnectionsFinishSchema } from "@/lib/api/game-payloads";
import {
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";

/**
 * POST /api/games/word-connections/finish: records one standalone Word
 * Connections win or loss for signed-in users against an approved bank puzzle.
 */
export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const body = await parseGameBody(wordConnectionsFinishSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "word_connections",
    mode: null,
    payload: body.data,
    score: 0,
  });

  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
