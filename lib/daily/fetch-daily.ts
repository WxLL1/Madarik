import type { DailyBundlePayload } from "@/lib/game/daily-bundle";
import { DAILY_PUZZLE_QUERY_KEY } from "@/lib/query-keys";

export { DAILY_PUZZLE_QUERY_KEY };

export const DAILY_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "DAILY_PUZZLE_NOT_FOUND",
  "DAILY_PUZZLE_UNAVAILABLE",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
] as const;

export type DailyFetchErrorCode = (typeof DAILY_FETCH_ERROR_CODES)[number];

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

const DAILY_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  DAILY_PUZZLE_NOT_FOUND: "لا يوجد لغز لهذا اليوم بعد.",
  DAILY_PUZZLE_UNAVAILABLE: "تعذّر تحميل لغز اليوم. حاول مرة أخرى لاحقًا.",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<DailyFetchErrorCode, string>;

export function getDailyFetchMessage(code: DailyFetchErrorCode): string {
  return DAILY_FETCH_MESSAGES[code];
}

/**
 * Versioned client request URL for the 6-stage daily bundle so browsers and
 * CDNs holding a pre-bundle cached `/api/daily` response never serve stale JSON
 * until Riyadh midnight.
 */
export const DAILY_BUNDLE_API_URL = "/api/daily?v=2" as const;

export interface FetchDailyPuzzleOptions {
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

async function requestDailyBundle(
  requestUrl: string,
  fetchImplementation: typeof fetch,
  init?: RequestInit,
): Promise<DailyBundlePayload | null> {
  let response: Response;
  try {
    response =
      init === undefined
        ? await fetchImplementation(requestUrl)
        : await fetchImplementation(requestUrl, init);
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
    const { dailyErrorResponseSchema } = await import("@/lib/api/daily");
    const parsedError = dailyErrorResponseSchema.safeParse(body);
    throw new DailyFetchError(
      parsedError.success ? parsedError.data.error.code : "INTERNAL_ERROR",
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const { dailyBundlePayloadSchema } = await import("@/lib/game/daily-bundle");
  const parsedPayload = dailyBundlePayloadSchema.safeParse(body);
  return parsedPayload.success ? parsedPayload.data : null;
}

export async function fetchDailyPuzzle({
  requestUrl = DAILY_BUNDLE_API_URL,
  fetchImplementation = fetch,
}: FetchDailyPuzzleOptions = {}): Promise<DailyBundlePayload> {
  const initial = await requestDailyBundle(requestUrl, fetchImplementation);
  if (initial !== null) {
    return initial;
  }

  // A 200 payload that fails the bundle schema can come from a stale HTTP
  // cache entry; re-fetch once bypassing browser cache before failing.
  const refreshed = await requestDailyBundle(requestUrl, fetchImplementation, {
    cache: "reload",
  });
  if (refreshed !== null) {
    return refreshed;
  }

  throw new DailyFetchError("INTERNAL_ERROR", "بيانات اللغز غير صالحة.");
}
