import { dailyErrorResponseSchema } from "@/lib/api/daily";
import { dailyPayloadSchema, type DailyPayload } from "@/lib/game/schemas";

/**
 * Client-side reason a daily puzzle could not be loaded. Mirrors the server
 * error codes (lib/api/daily) plus the network failure that never reaches the
 * server contract.
 */
export const DAILY_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "DAILY_PUZZLE_NOT_FOUND",
  "DAILY_PUZZLE_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;

export type DailyFetchErrorCode = (typeof DAILY_FETCH_ERROR_CODES)[number];

/** A missing puzzle is a stable daily fact, never worth re-requesting. */
export function isRetryableDailyFetchErrorCode(code: DailyFetchErrorCode): boolean {
  return code !== "DAILY_PUZZLE_NOT_FOUND";
}

export class DailyFetchError extends Error {
  constructor(
    readonly code: DailyFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DailyFetchError";
  }
}

/** Fixed Modern Standard Arabic copy per code; API messages stay API-facing. */
const DAILY_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  DAILY_PUZZLE_NOT_FOUND: "لا يوجد لغز لهذا اليوم بعد.",
  DAILY_PUZZLE_UNAVAILABLE: "تعذّر تحميل لغز اليوم. حاول مرة أخرى لاحقًا.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<DailyFetchErrorCode, string>;

export function getDailyFetchMessage(code: DailyFetchErrorCode): string {
  return DAILY_FETCH_MESSAGES[code];
}

export interface FetchDailyPuzzleOptions {
  /** Defaults to the Next.js route; injectable for tests and previews. */
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches and validates today's puzzle payload. Every failure — network,
 * HTTP error, or a contract violation — is thrown as a typed DailyFetchError
 * so the page can render an exact state instead of guessing.
 */
export async function fetchDailyPuzzle({
  requestUrl = "/api/daily",
  fetchImplementation = fetch,
}: FetchDailyPuzzleOptions = {}): Promise<DailyPayload> {
  let response: Response;
  try {
    response = await fetchImplementation(requestUrl);
  } catch {
    throw new DailyFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new DailyFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = dailyErrorResponseSchema.safeParse(body);
    throw new DailyFetchError(
      parsedError.success ? parsedError.data.error.code : "INTERNAL_ERROR",
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const parsedPayload = dailyPayloadSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new DailyFetchError("INTERNAL_ERROR", "بيانات اللغز غير صالحة.");
  }

  return parsedPayload.data;
}
