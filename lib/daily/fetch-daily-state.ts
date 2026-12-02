import type { DailyStateResponse } from "@/lib/api/daily-state";
import { DAILY_STATE_QUERY_KEY } from "@/lib/query-keys";

export { DAILY_STATE_QUERY_KEY };

/**
 * Client-side reason the server's daily state could not be loaded. Mirrors the
 * route's error codes (lib/api/game-errors) plus the network failure that
 * never reaches the server contract.
 */
export const DAILY_STATE_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "UNAUTHORIZED",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
] as const;

export type DailyStateFetchErrorCode = (typeof DAILY_STATE_FETCH_ERROR_CODES)[number];

/** A 401 is a stable guest fact, never worth re-requesting until the session
 *  changes. Rate limiting is transient; everything else retries briefly. */
export function isRetryableDailyStateFetchErrorCode(
  code: DailyStateFetchErrorCode,
): boolean {
  return code !== "UNAUTHORIZED";
}

export class DailyStateFetchError extends Error {
  constructor(
    readonly code: DailyStateFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DailyStateFetchError";
  }
}

/** Fixed Modern Standard Arabic copy per code; API messages stay API-facing. */
const DAILY_STATE_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  UNAUTHORIZED: "سجّل الدخول لعرض حالة لغز اليوم المحفوظة على الخادم.",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<DailyStateFetchErrorCode, string>;

export function getDailyStateFetchMessage(code: DailyStateFetchErrorCode): string {
  return DAILY_STATE_FETCH_MESSAGES[code];
}

/** Maps an API error code onto the fetcher's union; anything unexpected —
 *  including a contract the client does not know — degrades to INTERNAL_ERROR. */
function resolveStateErrorCode(code: string | null): DailyStateFetchErrorCode {
  return code !== null &&
    (DAILY_STATE_FETCH_ERROR_CODES as readonly string[]).includes(code)
    ? (code as DailyStateFetchErrorCode)
    : "INTERNAL_ERROR";
}

export interface FetchDailyStateOptions {
  /** Defaults to the state route; injectable for tests and previews. */
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches and validates the signed-in user's server-side daily state. Every
 * failure — network, HTTP error, or a contract violation — is thrown as a
 * typed DailyStateFetchError so the caller renders an exact state instead of
 * guessing.
 */
export async function fetchDailyState({
  requestUrl = "/api/games/daily/state",
  fetchImplementation = fetch,
}: FetchDailyStateOptions = {}): Promise<DailyStateResponse> {
  let response: Response;
  try {
    response = await fetchImplementation(requestUrl);
  } catch {
    throw new DailyStateFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new DailyStateFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const { gameErrorResponseSchema } = await import("@/lib/api/game-errors");
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const rawCode = parsedError.success ? parsedError.data.error.code : null;
    const code = resolveStateErrorCode(rawCode);

    throw new DailyStateFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const { dailyStateResponseSchema } = await import("@/lib/api/daily-state");
  const parsedPayload = dailyStateResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new DailyStateFetchError("INTERNAL_ERROR", "بيانات لغز اليوم غير صالحة.");
  }

  return parsedPayload.data;
}
