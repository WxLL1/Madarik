import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { nBackStateResponseSchema, type NBackStateResponse } from "@/lib/api/n-back";

/**
 * Client-side reasons loading N-Back state can fail. Mirrors /api/games/n-back/state
 * error codes plus transport failures before reaching the API.
 */
export const NBACK_STATE_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "UNAUTHORIZED",
  "INTERNAL_ERROR",
] as const;

export type NBackStateFetchErrorCode = (typeof NBACK_STATE_FETCH_ERROR_CODES)[number];

/** A 401 is a stable guest state, never worth retrying automatically. */
export function isRetryableNBackStateFetchErrorCode(
  code: NBackStateFetchErrorCode,
): boolean {
  return code !== "UNAUTHORIZED";
}

export class NBackStateFetchError extends Error {
  constructor(
    readonly code: NBackStateFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "NBackStateFetchError";
  }
}

export function formatRemainingNBackSessionsPhrase(count: number): string {
  if (count <= 1) {
    return "جلسة واحدة";
  }
  if (count === 2) {
    return "جلستان";
  }
  if (count <= 10) {
    return `${count} جلسات`;
  }
  return `${count} جلسة`;
}

const NBACK_STATE_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  UNAUTHORIZED: "سجّل الدخول لعرض تقدّمك المحفوظ على الخادم.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<NBackStateFetchErrorCode, string>;

export function getNBackStateFetchMessage(code: NBackStateFetchErrorCode): string {
  return NBACK_STATE_FETCH_MESSAGES[code];
}

export interface FetchNBackStateOptions {
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches and validates the signed-in player's N-Back unlock state and
 * qualifying 2-Back session progress from GET /api/games/n-back/state.
 */
export async function fetchNBackState({
  requestUrl = "/api/games/n-back/state",
  fetchImplementation = fetch,
}: FetchNBackStateOptions = {}): Promise<NBackStateResponse> {
  let response: Response;
  try {
    response = await fetchImplementation(requestUrl);
  } catch {
    throw new NBackStateFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new NBackStateFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: NBackStateFetchErrorCode =
      parsedError.success && parsedError.data.error.code === "UNAUTHORIZED"
        ? "UNAUTHORIZED"
        : "INTERNAL_ERROR";

    throw new NBackStateFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const parsedPayload = nBackStateResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new NBackStateFetchError("INTERNAL_ERROR", "بيانات تقدّم N-Back غير صالحة.");
  }

  return parsedPayload.data;
}
