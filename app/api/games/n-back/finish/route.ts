import {
  createGameSuccessResponse,
  gameSession,
  parseGameBody,
  recordGameResult,
  withGameRoute,
} from "@/lib/api/game-service";
import { nBackFinishSchema } from "@/lib/api/game-payloads";

export async function POST(request: Request): Promise<Response> {
  return withGameRoute(() => handlePOST(request));
}

async function handlePOST(request: Request): Promise<Response> {
  const session = await gameSession();
  if (!session.ok) {
    return session.response;
  }

  const body = await parseGameBody(nBackFinishSchema, request);
  if (!body.ok) {
    return body.response;
  }

  const result = await recordGameResult({
    userId: session.userId,
    game: "n_back",
    mode: String(body.data.level),
    payload: body.data,
    score: 0,
  });
  if (!result.ok) {
    return result.response;
  }

  return createGameSuccessResponse(result.data);
}
