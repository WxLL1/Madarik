import type {
  LeaderboardGame,
  LeaderboardMeResponse,
  LeaderboardResponse,
} from "@/lib/api/leaderboards";
import { LEADERBOARDS_QUERY_KEY } from "@/lib/query-keys";

export { LEADERBOARDS_QUERY_KEY };

/**
 * Client-side reason a leaderboard could not be loaded. Mirrors the
 * /api/leaderboards error codes (lib/api/game-errors) plus the network
 * failure that never reaches the server contract.
 */
export const LEADERBOARD_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "INVALID_PAYLOAD",
  "INTERNAL_ERROR",
] as const;

export type LeaderboardFetchErrorCode = (typeof LEADERBOARD_FETCH_ERROR_CODES)[number];

/** An unknown game or category is a stable fact, never worth re-requesting. */
export function isRetryableLeaderboardFetchErrorCode(
  code: LeaderboardFetchErrorCode,
): boolean {
  return code !== "INVALID_PAYLOAD";
}

export class LeaderboardFetchError extends Error {
  constructor(
    readonly code: LeaderboardFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LeaderboardFetchError";
  }
}

/** Fixed Modern Standard Arabic copy per code; API messages stay API-facing. */
const LEADERBOARD_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  INVALID_PAYLOAD: "هذه اللوحة غير معروفة.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<LeaderboardFetchErrorCode, string>;

export function getLeaderboardFetchMessage(code: LeaderboardFetchErrorCode): string {
  return LEADERBOARD_FETCH_MESSAGES[code];
}

export interface FetchLeaderboardOptions {
  /** Defaults to the /api/leaderboards route; injectable for tests. */
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

async function fetchAndParseLeaderboardJson(
  url: string,
  fetchImplementation: typeof fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImplementation(url);
  } catch {
    throw new LeaderboardFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new LeaderboardFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const { gameErrorResponseSchema } = await import("@/lib/api/game-errors");
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code =
      parsedError.success && parsedError.data.error.code === "INVALID_PAYLOAD"
        ? "INVALID_PAYLOAD"
        : "INTERNAL_ERROR";

    throw new LeaderboardFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  return body;
}

/**
 * Fetches and validates one public board. The category parameter follows the
 * fixed conditions per game (PRD §5.11): pass null for the boards without
 * categories. Every failure is thrown as a typed LeaderboardFetchError.
 */
export async function fetchLeaderboard(
  game: LeaderboardGame,
  category: string | null,
  {
    requestUrl = "/api/leaderboards",
    fetchImplementation = fetch,
  }: FetchLeaderboardOptions = {},
): Promise<LeaderboardResponse> {
  const search = new URLSearchParams({ game });
  if (category !== null) {
    search.set("category", category);
  }

  const body = await fetchAndParseLeaderboardJson(
    `${requestUrl}?${search.toString()}`,
    fetchImplementation,
  );

  const { leaderboardResponseSchema } = await import("@/lib/api/leaderboards");
  const parsedPayload = leaderboardResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new LeaderboardFetchError("INTERNAL_ERROR", "بيانات اللوحة غير صالحة.");
  }

  return parsedPayload.data;
}

/**
 * Fetches and validates the signed-in caller's personalized position across
 * all leaderboards without polluting public CDN-cached board responses.
 */
export async function fetchLeaderboardMe({
  requestUrl = "/api/leaderboards/me",
  fetchImplementation = fetch,
}: FetchLeaderboardOptions = {}): Promise<LeaderboardMeResponse> {
  const body = await fetchAndParseLeaderboardJson(requestUrl, fetchImplementation);

  const { leaderboardMeResponseSchema } = await import("@/lib/api/leaderboards");
  const parsedPayload = leaderboardMeResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new LeaderboardFetchError("INTERNAL_ERROR", "بيانات اللوحة غير صالحة.");
  }

  return parsedPayload.data;
}
