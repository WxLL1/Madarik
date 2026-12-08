import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { logicNextResponseSchema, type LogicNextResponse } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";

import { LOGIC_NEXT_QUERY_KEY } from "@/lib/query-keys";

export { LOGIC_NEXT_QUERY_KEY };

/**
 * Client-side reasons a Logic Grid puzzle load can fail. Mirrors route error
 * codes (lib/api/game-errors) plus network failures before reaching the API.
 */
export const LOGIC_FETCH_ERROR_CODES = [
  "NETWORK_ERROR",
  "RATE_LIMITED",
  "PUZZLE_UNAVAILABLE",
  "INVALID_PAYLOAD",
  "INTERNAL_ERROR",
] as const;

export type LogicFetchErrorCode = (typeof LOGIC_FETCH_ERROR_CODES)[number];

/** Only transient transport/server failures should auto-retry. */
export function isRetryableLogicFetchErrorCode(code: LogicFetchErrorCode): boolean {
  return code === "NETWORK_ERROR" || code === "INTERNAL_ERROR";
}

export class LogicFetchError extends Error {
  constructor(
    readonly code: LogicFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LogicFetchError";
  }
}

const LOGIC_FETCH_MESSAGES = {
  NETWORK_ERROR: "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.",
  RATE_LIMITED: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
  PUZZLE_UNAVAILABLE: "لا توجد ألغاز منطقية متاحة الآن. حاول لاحقًا.",
  INVALID_PAYLOAD: "بيانات اللغز المطلوب غير صالحة.",
  INTERNAL_ERROR: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
} as const satisfies Record<LogicFetchErrorCode, string>;

export function getLogicFetchMessage(code: LogicFetchErrorCode): string {
  return LOGIC_FETCH_MESSAGES[code];
}

function resolveLogicErrorCode(code: string | null): LogicFetchErrorCode {
  return code !== null && (LOGIC_FETCH_ERROR_CODES as readonly string[]).includes(code)
    ? (code as LogicFetchErrorCode)
    : "INTERNAL_ERROR";
}

export interface FetchLogicNextParams {
  readonly size?: LogicGridSize | null;
  readonly puzzleId?: number | null;
}

export interface FetchLogicNextOptions {
  readonly requestUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fetches an approved Logic Grid puzzle (without its solution) and the
 * approved puzzle catalog for the picker.
 */
export async function fetchLogicNext(
  params: FetchLogicNextParams = {},
  {
    requestUrl = "/api/games/logic/next",
    fetchImplementation = fetch,
  }: FetchLogicNextOptions = {},
): Promise<LogicNextResponse> {
  const search = new URLSearchParams();
  if (params.size !== undefined && params.size !== null) {
    search.set("size", String(params.size));
  }
  if (params.puzzleId !== undefined && params.puzzleId !== null) {
    search.set("id", String(params.puzzleId));
  }
  const queryString = search.toString();
  const targetUrl =
    queryString.length > 0 ? `${requestUrl}?${queryString}` : requestUrl;

  let response: Response;
  try {
    response = await fetchImplementation(targetUrl);
  } catch {
    throw new LogicFetchError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new LogicFetchError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const rawCode = parsedError.success ? parsedError.data.error.code : null;
    const code = resolveLogicErrorCode(rawCode);

    throw new LogicFetchError(
      code,
      parsedError.success ? parsedError.data.error.message : "استجابة خطأ غير صالحة.",
    );
  }

  const parsedPayload = logicNextResponseSchema.safeParse(body);
  if (!parsedPayload.success) {
    throw new LogicFetchError("INTERNAL_ERROR", "بيانات اللغز غير صالحة.");
  }

  return parsedPayload.data;
}
