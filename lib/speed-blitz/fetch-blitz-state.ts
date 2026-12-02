import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  blitzStateResponseSchema,
  type BlitzStateResponse,
} from "@/lib/api/speed-blitz";

import { BLITZ_STATE_QUERY_KEY } from "@/lib/query-keys";

export { BLITZ_STATE_QUERY_KEY };

/**
 * Client-side reasons loading Speed Blitz state can fail. Mirrors
 * /api/games/speed-blitz/state error codes plus transport failures.
 */
export const BLITZ_STATE_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "UNAUTHORIZED",
  "INTERNAL_ERROR",
] as const;

export type BlitzStateFetchErrorCode = (typeof BLITZ_STATE_FETCH_ERROR_CODES)[number];

/** A 401 is a stable guest state, never worth retrying automatically. */
export function isRetryableBlitzStateFetchErrorCode(
  code: BlitzStateFetchErrorCode,
): boolean {
  return code !== "UNAUTHORIZED";
}

export class BlitzStateFetchError extends Error {
  constructor(
    readonly code: BlitzStateFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BlitzStateFetchError";
  }
}

const BLITZ_STATE_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  UNAUTHORIZED: "سجّل الدخول لعرض تقدّمك المحفوظ على الخادم.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<BlitzStateFetchErrorCode, string>;

export function getBlitzStateFetchMessage(code: BlitzStateFetchErrorCode): string {
  return BLITZ_STATE_FETCH_MESSAGES[code];
}

export interface FetchBlitzStateOptions {
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches and validates the signed-in player's Speed Blitz state (daily run
 * count, weekly best, and personal best) from GET /api/games/speed-blitz/state.
 */
export async function fetchBlitzState({
  requestUrl = "/api/games/speed-blitz/state",
  fetchImplementation = fetch,
}: FetchBlitzStateOptions = {}): Promise<BlitzStateResponse> {
  let response: Response;
  try {
    response = await fetchImplementation(requestUrl);
  } catch {
    throw new BlitzStateFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new BlitzStateFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: BlitzStateFetchErrorCode =
      parsedError.success && parsedError.data.error.code === "UNAUTHORIZED"
        ? "UNAUTHORIZED"
        : "INTERNAL_ERROR";

    throw new BlitzStateFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const parsedPayload = blitzStateResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new BlitzStateFetchError(
      "INTERNAL_ERROR",
      "بيانات حالة التحدّي السريع غير صالحة.",
    );
  }

  return parsedPayload.data;
}
