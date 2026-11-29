import {
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import { matrixFinishSchema } from "@/lib/api/game-payloads";

export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const body = await parseGameBody(matrixFinishSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "matrix",
    mode: null,
    payload: body.data,
    score: 0,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
