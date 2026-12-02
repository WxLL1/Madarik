import type { MeResponse } from "@/lib/api/me";
import { ME_QUERY_KEY } from "@/lib/query-keys";

export { ME_QUERY_KEY };

/**
 * Client-side reason the profile could not be loaded. Mirrors the /api/me
 * error codes (lib/api/game-errors) plus the network failure that never
 * reaches the server contract.
 */
export const ME_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "UNAUTHORIZED",
  "INTERNAL_ERROR",
] as const;

export type MeFetchErrorCode = (typeof ME_FETCH_ERROR_CODES)[number];

/** A 401 is a stable guest fact (no session or an expired one), never worth
 * re-requesting until authentication changes. */
export function isRetryableMeFetchErrorCode(code: MeFetchErrorCode): boolean {
  return code !== "UNAUTHORIZED";
}

export class MeFetchError extends Error {
  constructor(
    readonly code: MeFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MeFetchError";
  }
}

/** Fixed Modern Standard Arabic copy per code; API messages stay API-facing. */
const ME_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  UNAUTHORIZED: "سجّل الدخول لعرض تقدّمك المحفوظ على الخادم.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<MeFetchErrorCode, string>;

export function getMeFetchMessage(code: MeFetchErrorCode): string {
  return ME_FETCH_MESSAGES[code];
}

export interface FetchMeOptions {
  /** Defaults to the /api/me route; injectable for tests and previews. */
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches and validates the signed-in user's profile payload. Every failure —
 * network, HTTP error, or a contract violation — is thrown as a typed
 * MeFetchError so the caller renders an exact state instead of guessing.
 */
export async function fetchMe({
  requestUrl = "/api/me",
  fetchImplementation = fetch,
}: FetchMeOptions = {}): Promise<MeResponse> {
  let response: Response;
  try {
    response = await fetchImplementation(requestUrl);
  } catch {
    throw new MeFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new MeFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const { gameErrorResponseSchema } = await import("@/lib/api/game-errors");
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code =
      parsedError.success && parsedError.data.error.code === "UNAUTHORIZED"
        ? "UNAUTHORIZED"
        : "INTERNAL_ERROR";

    throw new MeFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const { meResponseSchema } = await import("@/lib/api/me");
  const parsedPayload = meResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new MeFetchError("INTERNAL_ERROR", "بيانات الملف الشخصي غير صالحة.");
  }

  return parsedPayload.data;
}
