import { z } from "zod";

import { UnauthorizedError, requireUser } from "@/lib/auth-session";
import type { GameKey } from "@/lib/progression/daily-challenges";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  mapRpcErrorResponse,
} from "@/lib/api/game-errors";
import { gameResultSummarySchema, type GameResultSummary } from "@/lib/api/game-result";
import { safeRevalidateLeaderboard } from "@/lib/api/public-cache";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

/**
 * Shared plumbing for the game service routes (P2.3): the session guard, the
 * zod body gate, and the single record_game_result call every progression
 * write goes through (PRD §7). The route handlers stay thin.
 */

export type GameRouteResult<T> =
  { ok: true; data: T } | { ok: false; response: Response };

export type GameSessionResult =
  { ok: true; userId: string } | { ok: false; response: Response };

/** The validated session's user id, or a ready 401 response for guests. */
export async function gameSession(): Promise<GameSessionResult> {
  try {
    const session = await requireUser();
    return { ok: true, userId: session.user.id };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, response: createGameErrorResponse("UNAUTHORIZED") };
    }
    throw error;
  }
}

export function isGameRouteFailure<T>(
  result: GameRouteResult<T>,
): result is { ok: false; response: Response } {
  return !result.ok;
}

/**
 * Runs a route body so an unexpected failure (configuration, network) still
 * answers with the typed Arabic 500 instead of an HTML error page — the same
 * contract as GET /api/daily.
 */
export async function withGameRoute(
  handler: () => Promise<Response>,
): Promise<Response> {
  try {
    return await handler();
  } catch {
    return createGameErrorResponse("INTERNAL_ERROR");
  }
}

/** Parses and validates a JSON request body against the route's contract. */
export async function parseGameBody<T>(
  schema: z.ZodType<T>,
  request: Request,
): Promise<GameRouteResult<T>> {
  let json: unknown;

  try {
    json = await request.json();
  } catch {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }

  const parsed = schema.safeParse(json);

  if (!parsed.success) {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }

  return { ok: true, data: parsed.data };
}

/** Parses and validates a query string value against the route's contract. */
export function parseGameQuery<T>(
  schema: z.ZodType<T>,
  request: Request,
  name: string,
): GameRouteResult<T> {
  const value = new URL(request.url).searchParams.get(name);
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }

  return { ok: true, data: parsed.data };
}

/**
 * The one progression write every game goes through: the atomic
 * record_game_result rpc (PRD §7), called with the platform day derived from
 * the server clock — the SQL function re-verifies it.
 */
export async function recordGameResult(options: {
  userId: string;
  game: GameKey;
  mode: string | null;
  payload: unknown;
  score: number;
}): Promise<GameRouteResult<GameResultSummary>> {
  const platformDay = getRiyadhToday(new Date());
  const { data, error } = await createSupabaseServiceRoleClient().rpc(
    "record_game_result",
    {
      p_user: options.userId,
      p_game: options.game,
      p_platform_day: platformDay,
      p_mode: options.mode,
      p_payload: options.payload,
      p_score: options.score,
    },
  );

  if (error) {
    return { ok: false, response: mapRpcErrorResponse(error) };
  }

  const parsed = gameResultSummarySchema.safeParse(data);

  if (!parsed.success) {
    return { ok: false, response: createGameErrorResponse("INTERNAL_ERROR") };
  }

  safeRevalidateLeaderboard(
    options.game === "speed_blitz" ? "speed_blitz" : "xp",
  );
  return { ok: true, data: parsed.data };
}

export {
  createGameErrorResponse,
  createGameSuccessResponse,
  mapRpcErrorResponse,
  gameResultSummarySchema,
};
