import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import {
  UnauthorizedError,
  requireUser,
  type GetSessionOptions,
} from "@/lib/auth-session";
import type { GameKey } from "@/lib/progression/daily-challenges";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import {
  assertJsonPayloadBounds,
  CANONICAL_JSON_MAX_BYTES,
  CanonicalJsonLimitError,
} from "@/lib/api/canonical-json";
import {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  mapRpcErrorResponse,
} from "@/lib/api/game-errors";
import { gameResultSummarySchema, type GameResultSummary } from "@/lib/api/game-result";
import {
  claimSessionNonce,
  releaseSessionNonce,
  type ClientScoredGameKey,
  type GameSessionTokenPayload,
} from "@/lib/api/game-session-token";
import { safeRevalidateLeaderboard } from "@/lib/api/public-cache";
import { logServerError } from "@/lib/api/server-log";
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
export async function gameSession(
  options?: GetSessionOptions,
): Promise<GameSessionResult> {
  try {
    const session = await requireUser(options);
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

class PayloadTooLargeError extends RangeError {
  constructor() {
    super(`Request body exceeds ${CANONICAL_JSON_MAX_BYTES} bytes`);
  }
}

async function readBoundedRequestText(request: Request): Promise<string> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > CANONICAL_JSON_MAX_BYTES) {
      throw new PayloadTooLargeError();
    }
  }

  if (request.body === null) {
    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > CANONICAL_JSON_MAX_BYTES) {
      throw new PayloadTooLargeError();
    }
    return text;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > CANONICAL_JSON_MAX_BYTES) {
        await reader.cancel().catch(() => {});
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8", { fatal: true }).decode(merged);
}

/**
 * Runs a route body so an unexpected failure (configuration, network) still
 * answers with the typed Arabic 500 instead of an HTML error page — the same
 * contract as GET /api/daily.
 */
export async function withGameRoute(
  handler: () => Promise<Response>,
  route?: string,
): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    unstable_rethrow(error);
    logServerError(
      { event: "game_route_unhandled_error", route, code: "INTERNAL_ERROR" },
      error,
    );
    return createGameErrorResponse("INTERNAL_ERROR");
  }
}

/** Parses and validates a JSON request body against the route's contract and payload bounds. */
export async function parseGameBody<T>(
  schema: z.ZodType<T>,
  request: Request,
): Promise<GameRouteResult<T>> {
  let json: unknown;

  try {
    const rawText = await readBoundedRequestText(request);
    json = JSON.parse(rawText);
    assertJsonPayloadBounds(json);
  } catch (error) {
    if (
      !(error instanceof SyntaxError) &&
      !(error instanceof PayloadTooLargeError) &&
      !(error instanceof CanonicalJsonLimitError) &&
      !(error instanceof TypeError)
    ) {
      logServerError(
        { event: "game_body_read_failed", code: "INVALID_PAYLOAD" },
        error,
      );
    }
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
    const mapped = mapRpcErrorResponse(error);
    if (mapped.status >= 500) {
      logServerError(
        {
          event: "record_game_result_rpc_failed",
          details: { game: options.game },
        },
        error,
      );
    }
    return { ok: false, response: mapped };
  }

  const parsed = gameResultSummarySchema.safeParse(data);

  if (!parsed.success) {
    logServerError(
      {
        event: "record_game_result_invalid_summary",
        code: "INTERNAL_ERROR",
        details: { game: options.game },
      },
      parsed.error,
    );
    return { ok: false, response: createGameErrorResponse("INTERNAL_ERROR") };
  }

  safeRevalidateLeaderboard(
    options.game === "speed_blitz"
      ? ["speed_blitz", "xp", "weekly_xp"]
      : ["xp", "weekly_xp"],
  );
  return { ok: true, data: parsed.data };
}

/**
 * Claims the server-issued session nonce atomically before calling
 * `record_game_result`, releasing the nonce only if recording failed due to
 * a retryable 5xx error so transient retry flows work without permitting replay.
 */
export async function recordGameResultWithSessionToken(options: {
  userId: string;
  game: ClientScoredGameKey;
  mode: string | null;
  payload: unknown;
  score: number;
  sessionToken: GameSessionTokenPayload;
  client?: ReturnType<typeof createSupabaseServiceRoleClient>;
}): Promise<GameRouteResult<GameResultSummary>> {
  const client = options.client ?? createSupabaseServiceRoleClient();
  const claimStatus = await claimSessionNonce({
    client,
    token: options.sessionToken,
  });

  if (claimStatus === "replayed") {
    return { ok: false, response: createGameErrorResponse("INVALID_PAYLOAD") };
  }
  if (claimStatus === "error") {
    return { ok: false, response: createGameErrorResponse("INTERNAL_ERROR") };
  }

  const result = await recordGameResult({
    userId: options.userId,
    game: options.game,
    mode: options.mode,
    payload: options.payload,
    score: options.score,
  });

  if (!result.ok && result.response.status >= 500) {
    await releaseSessionNonce({
      client,
      token: options.sessionToken,
    });
  }

  return result;
}

export {
  createGameErrorResponse,
  createGameSuccessResponse,
  createRateLimitErrorResponse,
  mapRpcErrorResponse,
  gameResultSummarySchema,
};
